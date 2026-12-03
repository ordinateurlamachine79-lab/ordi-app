import { Injectable, inject, signal } from '@angular/core';
import {
    addDoc,
    collection,
    doc,
    getDoc,
    getDocs,
    onSnapshot,
    query,
    serverTimestamp,
    setDoc,
    Unsubscribe,
    updateDoc,
    where,
} from 'firebase/firestore';
import { firestoreDb } from '../firebase.config';
import { RingtoneService } from './ringtone';

export interface IncomingCall {
    callId: string;
    chatId: string;
    callerUid: string;
    callerName: string;
    type: 'audio' | 'video';
}

const RTC_CONFIG: RTCConfiguration = {
    iceServers: [
        { urls: ['stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'] },
    ],
};

@Injectable({ providedIn: 'root' })
export class CallService {
    private ringtone = inject(RingtoneService);
    private pc: RTCPeerConnection | null = null;
    private callDocUnsub: Unsubscribe | null = null;
    private candidatesUnsub: Unsubscribe | null = null;
    private incomingUnsub: Unsubscribe | null = null;

    localStream = signal<MediaStream | null>(null);
    remoteStream = signal<MediaStream | null>(null);
    callState = signal<'idle' | 'calling' | 'ringing' | 'connected' | 'ended'>('idle');
    currentCallId = signal<string | null>(null);
    incomingCall = signal<IncomingCall | null>(null);

    isMuted = signal(false);
    isCameraOff = signal(false);

    // Écoute globale des appels entrants pour l'utilisateur connecté
    listenForIncomingCalls(myUid: string): void {
        this.incomingUnsub?.();
        const q = query(
            collection(firestoreDb, 'calls'),
            where('calleeUid', '==', myUid),
            where('status', '==', 'ringing')
        );

        this.incomingUnsub = onSnapshot(q, (snap) => {
            if (snap.empty) {
                this.incomingCall.set(null);
                if (this.callState() !== 'calling') {
                    this.ringtone.stop();
                }
                return;
            }
            const d = snap.docs[0];
            const data = d.data();
            this.incomingCall.set({
                callId: d.id,
                chatId: data['chatId'] || '',
                callerUid: data['callerUid'] || '',
                callerName: data['callerName'] || 'Utilisateur',
                type: data['type'] || 'audio',
            });
            this.ringtone.startIncomingRing();
        });
    }

    // 1. Démarrer un appel (Appelant)
    async startCall(params: {
        chatId: string;
        callerUid: string;
        callerName: string;
        calleeUid: string;
        calleeName: string;
        type: 'audio' | 'video';
    }): Promise<string> {
        await this.setupMedia(params.type);
        this.createPeerConnection();
        this.callState.set('calling');
        this.ringtone.startOutgoingRing();

        const callRef = doc(collection(firestoreDb, 'calls'));
        this.currentCallId.set(callRef.id);

        const callerCandidates = collection(callRef, 'callerCandidates');
        const calleeCandidates = collection(callRef, 'calleeCandidates');

        this.pc!.onicecandidate = (event) => {
            if (event.candidate) {
                addDoc(callerCandidates, event.candidate.toJSON());
            }
        };

        const offer = await this.pc!.createOffer();
        await this.pc!.setLocalDescription(offer);

        const now = new Date().toLocaleString('fr-FR', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
        });

        await setDoc(callRef, {
            chatId: params.chatId,
            participants: [params.callerUid, params.calleeUid],
            callerUid: params.callerUid,
            callerName: params.callerName,
            calleeUid: params.calleeUid,
            name: params.calleeName,
            date: now,
            type: params.type,
            direction: 'outgoing',
            status: 'ringing',
            offer: { type: offer.type, sdp: offer.sdp },
            createdAt: serverTimestamp(),
        });

        // Attendre la réponse du destinataire
        this.callDocUnsub = onSnapshot(callRef, async (snap) => {
            const data = snap.data();
            if (!data) return;

            if (data['answer'] && !this.pc?.currentRemoteDescription) {
                await this.pc?.setRemoteDescription(new RTCSessionDescription(data['answer']));
                this.callState.set('connected');
            }

            this.ringtone.stop();

            if (data['status'] === 'ended' || data['status'] === 'rejected') {
                this.cleanup();
            }
        });

        // Récupérer les ICE candidates du destinataire
        this.candidatesUnsub = onSnapshot(calleeCandidates, (snap) => {
            snap.docChanges().forEach((change) => {
                if (change.type === 'added') {
                    this.pc?.addIceCandidate(new RTCIceCandidate(change.doc.data()));
                }
            });
        });

        return callRef.id;
    }

    // 2. Décrocher un appel (Destinataire)
    async answerCall(callId: string, type: 'audio' | 'video'): Promise<void> {
        this.ringtone.stop();
        await this.setupMedia(type);
        this.createPeerConnection();
        this.currentCallId.set(callId);
        this.incomingCall.set(null);

        const callRef = doc(firestoreDb, 'calls', callId);
        const callerCandidates = collection(callRef, 'callerCandidates');
        const calleeCandidates = collection(callRef, 'calleeCandidates');

        this.pc!.onicecandidate = (event) => {
            if (event.candidate) {
                addDoc(calleeCandidates, event.candidate.toJSON());
            }
        };

        const callSnap = await getDoc(callRef);
        const callData = callSnap.data();
        if (!callData?.['offer']) return;

        await this.pc!.setRemoteDescription(new RTCSessionDescription(callData['offer']));
        const answer = await this.pc!.createAnswer();
        await this.pc!.setLocalDescription(answer);

        // Dans answerCall, remplace l'updateDoc par :
        await updateDoc(callRef, {
            answer: { type: answer.type, sdp: answer.sdp },
            status: 'connected',
            seenByCallee: true,
        });

        this.callState.set('connected');

        this.candidatesUnsub = onSnapshot(callerCandidates, (snap) => {
            snap.docChanges().forEach((change) => {
                if (change.type === 'added') {
                    this.pc?.addIceCandidate(new RTCIceCandidate(change.doc.data()));
                }
            });
        });

        this.callDocUnsub = onSnapshot(callRef, (snap) => {
            if (snap.data()?.['status'] === 'ended') {
                this.cleanup();
            }
        });
    }

    // 3. Refuser un appel entrant
    async rejectCall(callId: string): Promise<void> {
        this.ringtone.stop();
        this.incomingCall.set(null);
        await updateDoc(doc(firestoreDb, 'calls', callId), {
            status: 'rejected',
            direction: 'missed',
            seenByCallee: false,
        });
    }

    // 4. Raccrocher (marque aussi l'appel en manqué s'il n'a pas été décroché)
    async endCall(): Promise<void> {
        const id = this.currentCallId();
        if (id) {
            const wasConnected = this.callState() === 'connected';
            await updateDoc(doc(firestoreDb, 'calls', id), {
                status: 'ended',
                ...(wasConnected ? {} : { direction: 'missed', seenByCallee: false }),
            }).catch(() => { });
        }
        this.cleanup();
    }

    // 5. Remettre à zéro le badge des appels manqués
    async markMissedCallsAsSeen(myUid: string): Promise<void> {
        const q = query(
            collection(firestoreDb, 'calls'),
            where('calleeUid', '==', myUid)
        );
        const snap = await getDocs(q);
        const tasks = snap.docs
            .filter((d) => d.data()['direction'] === 'missed' && d.data()['seenByCallee'] === false)
            .map((d) => updateDoc(d.ref, { seenByCallee: true }).catch(() => { }));
        await Promise.all(tasks);
    }

    toggleMute(): void {
        const stream = this.localStream();
        if (!stream) return;
        const next = !this.isMuted();
        stream.getAudioTracks().forEach((t) => (t.enabled = !next));
        this.isMuted.set(next);
    }

    toggleCamera(): void {
        const stream = this.localStream();
        if (!stream) return;
        const next = !this.isCameraOff();
        stream.getVideoTracks().forEach((t) => (t.enabled = !next));
        this.isCameraOff.set(next);
    }

    private async setupMedia(type: 'audio' | 'video'): Promise<void> {
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: type === 'video',
        });
        this.localStream.set(stream);
        this.isMuted.set(false);
        this.isCameraOff.set(type !== 'video');
    }

    private createPeerConnection(): void {
        this.pc = new RTCPeerConnection(RTC_CONFIG);
        const remote = new MediaStream();
        this.remoteStream.set(remote);

        this.localStream()?.getTracks().forEach((track) => {
            this.pc!.addTrack(track, this.localStream()!);
        });

        this.pc.ontrack = (event) => {
            event.streams[0].getTracks().forEach((track) => remote.addTrack(track));
            this.remoteStream.set(new MediaStream(remote.getTracks()));
        };
    }

    private cleanup(): void {
        this.ringtone.stop();
        this.callDocUnsub?.();
        this.candidatesUnsub?.();
        this.callDocUnsub = null;
        this.candidatesUnsub = null;

        this.localStream()?.getTracks().forEach((t) => t.stop());
        this.localStream.set(null);
        this.remoteStream.set(null);

        this.pc?.close();
        this.pc = null;
        this.currentCallId.set(null);
        this.callState.set('ended');
    }
}