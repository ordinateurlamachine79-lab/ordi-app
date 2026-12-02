import { Injectable } from '@angular/core';
import {
    doc,
    getDoc,
    getDocs,
    where,
    setDoc,
    updateDoc,
    addDoc,
    collection,
    increment,
    onSnapshot,
    orderBy,
    query,
    serverTimestamp,
    Unsubscribe,
} from 'firebase/firestore';
import { firestoreDb } from '../firebase.config';

export interface ChatMessage {
    id: string;
    senderUid: string;
    senderName: string;
    type: 'text' | 'image' | 'audio' | 'document';
    text?: string;
    mediaUrl?: string;
    fileName?: string;
    audioDuration?: string;
    time: string;
    status?: 'sending' | 'sent' | 'delivered' | 'read';
    replyTo?: { author: string; text: string };
}

export type ChatActivity = 'typing' | 'recording' | 'sending_media' | null;

@Injectable({
    providedIn: 'root',
})
export class Firestore {
    listenToMessages(
        chatId: string,
        callback: (messages: ChatMessage[]) => void
    ): Unsubscribe {
        const messagesRef = collection(firestoreDb, 'chats', chatId, 'messages');
        const q = query(messagesRef, orderBy('createdAt', 'asc'));

        return onSnapshot(q, (snapshot) => {
            const list: ChatMessage[] = snapshot.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<ChatMessage, 'id'>),
            }));
            callback(list);
        });
    }

    async setActivityStatus(chatId: string, uid: string, activity: ChatActivity): Promise<void> {
        if (!chatId || !uid) return;
        const parentCollection = chatId.includes('_') ? 'chats' : 'groups';
        const chatRef = doc(firestoreDb, parentCollection, chatId);
        await setDoc(
            chatRef,
            {
                activity: { [uid]: activity },
                typing: { [uid]: activity === 'typing' }, // garde la compatibilité avec les 3 points
            },
            { merge: true }
        );
    }

    async sendMessage(
        chatId: string,
        message: Omit<ChatMessage, 'id'>
    ): Promise<void> {
        const messagesRef = collection(firestoreDb, 'chats', chatId, 'messages');
        await addDoc(messagesRef, {
            ...message,
            status: 'sent',
            createdAt: serverTimestamp(),
        });

        const preview =
            message.type === 'text'
                ? message.text || ''
                : message.type === 'audio'
                    ? 'Message vocal'
                    : message.type === 'image'
                        ? 'Photo'
                        : message.fileName || 'Document';

        const isPrivate = chatId.includes('_');

        if (isPrivate) {
            const participants = chatId.split('_');
            const otherUid = participants.find((uid) => uid !== message.senderUid);
            const chatRef = doc(firestoreDb, 'chats', chatId);

            await setDoc(
                chatRef,
                {
                    participants,
                    lastMessage: preview,
                    lastMessageTime: message.time,
                    lastMessageSenderUid: message.senderUid,
                    lastMessageStatus: 'sent',
                    updatedAt: serverTimestamp(),
                },
                { merge: true }
            );

            if (otherUid) {
                await updateDoc(chatRef, {
                    [`unreadCounts.${otherUid}`]: increment(1),
                });
            }
        } else {
            // Cas groupe : on met à jour le document dans 'groups'
            const groupRef = doc(firestoreDb, 'groups', chatId);
            const groupSnap = await getDoc(groupRef);
            if (groupSnap.exists()) {
                const members: string[] = groupSnap.data()['members'] || [];
                const updates: Record<string, unknown> = {
                    lastMessage: preview,
                    time: message.time,
                    lastMessageSenderUid: message.senderUid,
                    lastMessageStatus: 'sent',
                    updatedAt: serverTimestamp(),
                };
                for (const memberUid of members) {
                    if (memberUid !== message.senderUid) {
                        updates[`unreadCounts.${memberUid}`] = increment(1);
                    }
                }
                await updateDoc(groupRef, updates);
            }
        }
    }

    async markChatAsDelivered(chatId: string, myUid: string): Promise<void> {
        const parentCollection = chatId.includes('_') ? 'chats' : 'groups';
        await updateDoc(doc(firestoreDb, parentCollection, chatId), {
            lastMessageStatus: 'delivered',
        }).catch(() => { });

        // Passe les messages 'sent' de l'autre utilisateur en 'delivered'
        const q = query(
            collection(firestoreDb, 'chats', chatId, 'messages'),
            where('status', '==', 'sent')
        );
        const snap = await getDocs(q);
        for (const d of snap.docs) {
            if (d.data()['senderUid'] !== myUid) {
                await updateDoc(d.ref, { status: 'delivered' }).catch(() => { });
            }
        }
    }

    async markAsRead(chatId: string, messageId: string): Promise<void> {
        const msgRef = doc(firestoreDb, 'chats', chatId, 'messages', messageId);
        await updateDoc(msgRef, { status: 'read' });

        // Met à jour le statut du dernier message dans la liste (coches bleues)
        const parentCollection = chatId.includes('_') ? 'chats' : 'groups';
        await updateDoc(doc(firestoreDb, parentCollection, chatId), {
            lastMessageStatus: 'read',
        }).catch(() => { });
    }

    async resetUnreadCount(chatId: string, myUid: string): Promise<void> {
        const parentCollection = chatId.includes('_') ? 'chats' : 'groups';
        await updateDoc(doc(firestoreDb, parentCollection, chatId), {
            [`unreadCounts.${myUid}`]: 0,
        }).catch(() => { });
    }

    async markAsDelivered(chatId: string, messageId: string): Promise<void> {
        const msgRef = doc(firestoreDb, 'chats', chatId, 'messages', messageId);
        await updateDoc(msgRef, { status: 'delivered' });
    }
}