import { Injectable, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import {
    GoogleAuthProvider,
    signInWithCredential,
    signInWithPopup,
    signOut,
    onAuthStateChanged,
    User,
} from 'firebase/auth';
import { collection, doc, getDoc, getDocs, query, setDoc, where, updateDoc } from 'firebase/firestore';
import { firebaseAuth, firestoreDb } from '../firebase.config';
import { Drive } from './drive';

export interface BlockedContact {
    uid: string;
    username: string;
    ordiNumber: string;
    photoUrl?: string | null;
}

export interface PrivacySettings {
    lastSeen: 'everyone' | 'contacts' | 'except' | 'nobody';
    onlineStatus: 'everyone' | 'same';
    profilePhoto: 'everyone' | 'contacts' | 'except' | 'nobody';
    about: 'everyone' | 'contacts' | 'except' | 'nobody';
    links: 'everyone' | 'contacts' | 'except' | 'nobody';
    status: 'contacts' | 'except' | 'only' | 'close';
    statusAllowShare: boolean;
    disappearingTimer: '24h' | '7d' | '90d' | 'off';
    groups: 'everyone' | 'contacts' | 'except';
    silenceUnknownCalls: boolean;
    syncContacts: boolean;
    blockedUsers: BlockedContact[];
    blockUnknownMessages: boolean;
    protectCallIp: boolean;
    disableLinkPreviews: boolean;
    strictAccount: boolean;
}

export interface UserProfile {
    uid: string;
    username: string;
    email: string;
    ordiNumber: string; // Numéro unique à 3 chiffres
    photoUrl: string | null;
    driveFolderId: string | null;
    createdAt: string;
    // Nouveaux champs d'édition de profil
    infoText?: string;
    infoDuration?: string;
    infoVisibility?: string;
    handle?: string;
    handleContactPrivacy?: 'everyone' | 'key';
    links?: string[];
    privacy?: PrivacySettings;
    loginPassword?: string;
}

@Injectable({
    providedIn: 'root',
})
export class AuthService {

    private drive = inject(Drive);

    currentUser = signal<User | null>(null);
    userProfile = signal<UserProfile | null>(null);

    constructor() {
        onAuthStateChanged(firebaseAuth, async (user) => {
            this.currentUser.set(user);
            if (user) {
                await this.loadUserProfile(user.uid);
            } else {
                this.userProfile.set(null);
            }
        });
    }



    // Mise à jour instantanée sur Firebase, puis synchro Drive en arrière-plan
    async updateUserProfile(
        updates: Partial<UserProfile>,
        newPhotoFile?: File | null
    ): Promise<void> {
        const current = this.userProfile();
        if (!current) return;

        const payload: Partial<UserProfile> = { ...updates };

        if (newPhotoFile) {
            payload.photoUrl = await this.createAvatarBase64(newPhotoFile);
        }

        // 1. Écriture immédiate dans Firebase
        const userRef = doc(firestoreDb, 'users', current.uid);
        await updateDoc(userRef, payload);

        const updatedProfile = { ...current, ...payload };
        this.userProfile.set(updatedProfile);

        // 2. Sauvegarde Google Drive en arrière-plan (ne bloque pas l'interface)
        if (updatedProfile.driveFolderId) {
            const folderId = updatedProfile.driveFolderId;
            if (newPhotoFile) {
                this.drive.uploadFile(folderId, 'Profil', newPhotoFile).catch(() => { });
            }
            const { photoUrl, ...profileForDrive } = updatedProfile;
            this.drive
                .updateUserInfo(folderId, {
                    ...profileForDrive,
                    updatedAt: new Date().toISOString(),
                })
                .catch(() => { });
        }
    }

    // Connexion Google : fenêtre native sur Android APK, popup classique sur le Web
    async signInWithGoogle(): Promise<{ user: User; isNewUser: boolean }> {
        let user: User;

        if (Capacitor.isNativePlatform()) {
            const result = await FirebaseAuthentication.signInWithGoogle();
            const idToken = result.credential?.idToken;
            if (!idToken) {
                throw new Error('Jeton Google introuvable.');
            }
            const credential = GoogleAuthProvider.credential(idToken);
            const userCredential = await signInWithCredential(firebaseAuth, credential);
            user = userCredential.user;
        } else {
            const provider = new GoogleAuthProvider();
            const credential = await signInWithPopup(firebaseAuth, provider);
            user = credential.user;
        }

        const snap = await getDoc(doc(firestoreDb, 'users', user.uid));
        if (snap.exists()) {
            this.userProfile.set(snap.data() as UserProfile);
            return { user, isNewUser: false };
        }

        return { user, isNewUser: true };
    }


    // Création de compte 100 % Firebase (rapide), puis création du dossier Drive en arrière-plan
    async completeProfile(username: string, photoFile: File | null): Promise<UserProfile> {
        const user = firebaseAuth.currentUser;
        if (!user) throw new Error('Aucun utilisateur connecté.');

        // 1. Générer le numéro unique à 3 chiffres
        const ordiNumber = await this.generateUnique3DigitNumber();

        // 2. Compresser la photo localement (quelques millisecondes)
        let photoUrl: string | null = user.photoURL || null;
        if (photoFile) {
            try {
                photoUrl = await this.createAvatarBase64(photoFile);
            } catch (err) {
                console.error('Erreur compression avatar:', err);
            }
        }

        // 3. Sauvegarder immédiatement dans Firestore -> l'utilisateur entre tout de suite dans l'app
        const profile: UserProfile = {
            uid: user.uid,
            username,
            email: user.email || '',
            ordiNumber,
            photoUrl,
            driveFolderId: null,
            createdAt: new Date().toISOString(),
        };

        await setDoc(doc(firestoreDb, 'users', user.uid), profile);
        this.userProfile.set(profile);

        // 4. Créer le dossier Drive et y envoyer la photo en arrière-plan (sans bloquer)
        this.syncNewUserToDriveInBackground(profile, photoFile);

        return profile;
    }

    private syncNewUserToDriveInBackground(profile: UserProfile, photoFile: File | null): void {
        this.drive
            .createUserFolder(profile.uid, profile.username, profile.email)
            .then(async (folderId) => {
                if (!folderId) return;

                // Enregistre le driveFolderId dans Firestore dès qu'il est prêt
                await updateDoc(doc(firestoreDb, 'users', profile.uid), { driveFolderId: folderId });
                const current = this.userProfile();
                if (current && current.uid === profile.uid) {
                    this.userProfile.set({ ...current, driveFolderId: folderId });
                }

                // Upload de la photo de profil en arrière-plan
                if (photoFile) {
                    this.drive.uploadFile(folderId, 'Profil', photoFile).catch(() => { });
                }
            })
            .catch((err) => console.error('Synchro Drive arrière-plan échouée:', err));
    }


    private async generateUnique3DigitNumber(): Promise<string> {
        const usersRef = collection(firestoreDb, 'users');
        for (let i = 0; i < 30; i++) {
            const candidate = Math.floor(100 + Math.random() * 900).toString();
            const q = query(usersRef, where('ordiNumber', '==', candidate));
            const snap = await getDocs(q);
            if (snap.empty) return candidate;
        }
        return Math.floor(100 + Math.random() * 900).toString();
    }

    async checkOrdiNumberExists(ordiNumber: string): Promise<boolean> {
        const q = query(
            collection(firestoreDb, 'users'),
            where('ordiNumber', '==', ordiNumber.trim())
        );
        const snap = await getDocs(q);
        return !snap.empty;
    }

    async checkOrdiNumberStatus(
        ordiNumber: string
    ): Promise<{ exists: boolean; requiresPassword: boolean; username?: string }> {
        const q = query(
            collection(firestoreDb, 'users'),
            where('ordiNumber', '==', ordiNumber.trim())
        );
        const snap = await getDocs(q);
        if (snap.empty) {
            return { exists: false, requiresPassword: false };
        }

        const data = snap.docs[0].data() as UserProfile;
        const hasPassword = Boolean(data.loginPassword && data.loginPassword.trim().length > 0);
        return {
            exists: true,
            requiresPassword: hasPassword,
            username: data.username,
        };
    }

    async verifyOrdiNumberPassword(ordiNumber: string, password: string): Promise<boolean> {
        const q = query(
            collection(firestoreDb, 'users'),
            where('ordiNumber', '==', ordiNumber.trim())
        );
        const snap = await getDocs(q);
        if (snap.empty) return false;

        const saved = ((snap.docs[0].data() as UserProfile).loginPassword || '').trim();
        return saved.length > 0 && saved === password.trim();
    }

    async logout(): Promise<void> {
        if (Capacitor.isNativePlatform()) {
            await FirebaseAuthentication.signOut().catch(() => { });
        }
        await signOut(firebaseAuth);
        this.userProfile.set(null);
    }

    private async loadUserProfile(uid: string): Promise<void> {
        const snap = await getDoc(doc(firestoreDb, 'users', uid));
        if (snap.exists()) {
            this.userProfile.set(snap.data() as UserProfile);
        }
    }

    private createAvatarBase64(file: File): Promise<string> {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
                const img = new Image();
                img.onload = () => {
                    const size = 200;
                    const canvas = document.createElement('canvas');
                    canvas.width = size;
                    canvas.height = size;
                    const ctx = canvas.getContext('2d');
                    if (!ctx) return reject('Canvas indisponible');

                    const min = Math.min(img.width, img.height);
                    const sx = (img.width - min) / 2;
                    const sy = (img.height - min) / 2;
                    ctx.drawImage(img, sx, sy, min, min, 0, 0, size, size);

                    resolve(canvas.toDataURL('image/jpeg', 0.75));
                };
                img.onerror = reject;
                img.src = reader.result as string;
            };
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }
}