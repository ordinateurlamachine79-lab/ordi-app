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

export type MessageType =
    | 'text'
    | 'image'
    | 'video'
    | 'audio'
    | 'document'
    | 'gif'
    | 'sticker'
    | 'location'
    | 'contact'
    | 'poll'
    | 'event';

export interface PollOption {
    id: string;
    text: string;
    votes: string[];
}

export interface ChatMessage {
    id: string;
    senderUid: string;
    senderName: string;
    type: MessageType;
    text?: string;
    mediaUrl?: string;
    fileName?: string;
    audioDuration?: string;
    time: string;
    status?: 'sending' | 'sent' | 'delivered' | 'read';
    replyTo?: { author: string; text: string };
    location?: { lat: number; lng: number; label: string };
    contact?: { name: string; ordiNumber: string; photoUrl?: string | null };
    poll?: { question: string; options: PollOption[]; allowMultiple: boolean };
    event?: { title: string; date: string; time: string; description?: string; going: string[] };
}

export type RichMessagePayload = Pick<
    ChatMessage,
    'type' | 'text' | 'mediaUrl' | 'location' | 'contact' | 'poll' | 'event'
>;

export type ChatActivity = 'typing' | 'recording' | 'sending_media' | null;

@Injectable({
    providedIn: 'root',
})
export class Firestore {

    private readonly pushScriptUrl =
        'https://script.google.com/macros/s/AKfycbyh5bI9ZPkCSjobsGxKU_c9Xc7Z7skOHj6qtNiRRYHbVNC8Xqv3i8Wk7ngDwawkSuB96g/exec';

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
                typing: { [uid]: activity === 'typing' },
            },
            { merge: true }
        );
    }

    private buildPreview(message: Omit<ChatMessage, 'id'>): string {
        switch (message.type) {
            case 'text':
                return message.text || '';
            case 'audio':
                return 'Message vocal';
            case 'image':
                return 'Photo';
            case 'video':
                return 'Vidéo';
            case 'gif':
                return 'GIF';
            case 'sticker':
                return 'Sticker';
            case 'location':
                return `Localisation : ${message.location?.label || 'Position'}`;
            case 'contact':
                return `Contact : ${message.contact?.name || ''}`;
            case 'poll':
                return `Sondage : ${message.poll?.question || ''}`;
            case 'event':
                return `Événement : ${message.event?.title || ''}`;
            default:
                return message.fileName || 'Document';
        }
    }

    async sendMessage(
        chatId: string,
        message: Omit<ChatMessage, 'id'>
    ): Promise<void> {
        const cleanMessage = Object.fromEntries(
            Object.entries(message).filter(([, v]) => v !== undefined)
        );

        const messagesRef = collection(firestoreDb, 'chats', chatId, 'messages');
        await addDoc(messagesRef, {
            ...cleanMessage,
            status: 'sent',
            createdAt: serverTimestamp(),
        });

        const preview = this.buildPreview(message);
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

                this.notifyRecipientsByPush([otherUid], {
                    title: message.senderName,
                    body: preview,
                    chatId,
                }).catch(() => { });
            }
        } else {
            const groupRef = doc(firestoreDb, 'groups', chatId);
            const groupSnap = await getDoc(groupRef);
            if (groupSnap.exists()) {
                const groupData = groupSnap.data();
                const members: string[] = groupData['members'] || [];
                const groupName: string = groupData['name'] || 'Groupe';
                const recipientUids = members.filter((uid) => uid !== message.senderUid);

                const updates: Record<string, unknown> = {
                    lastMessage: preview,
                    time: message.time,
                    lastMessageSenderUid: message.senderUid,
                    lastMessageStatus: 'sent',
                    updatedAt: serverTimestamp(),
                };
                for (const memberUid of recipientUids) {
                    updates[`unreadCounts.${memberUid}`] = increment(1);
                }
                await updateDoc(groupRef, updates);

                if (recipientUids.length > 0) {
                    this.notifyRecipientsByPush(recipientUids, {
                        title: groupName,
                        body: `${message.senderName}: ${preview}`,
                        chatId,
                    }).catch(() => { });
                }
            }
        }
    }

    private async notifyRecipientsByPush(
        recipientUids: string[],
        payload: { title: string; body: string; chatId: string }
    ): Promise<void> {
        const tokenSet = new Set<string>();

        await Promise.all(
            recipientUids.map(async (uid) => {
                const snap = await getDoc(doc(firestoreDb, 'users', uid));
                if (!snap.exists()) return;
                const data = snap.data();
                if (Array.isArray(data['fcmTokens'])) {
                    for (const t of data['fcmTokens']) {
                        if (typeof t === 'string' && t) tokenSet.add(t);
                    }
                }
                if (typeof data['fcmToken'] === 'string' && data['fcmToken']) {
                    tokenSet.add(data['fcmToken']);
                }
            })
        );

        const tokens = Array.from(tokenSet);
        if (tokens.length === 0) return;

        await fetch(this.pushScriptUrl, {
            method: 'POST',
            redirect: 'follow',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
                action: 'sendPush',
                tokens,
                title: payload.title,
                body: payload.body,
                chatId: payload.chatId,
            }),
        });
    }

    async votePoll(chatId: string, messageId: string, optionId: string, uid: string): Promise<void> {
        const msgRef = doc(firestoreDb, 'chats', chatId, 'messages', messageId);
        const snap = await getDoc(msgRef);
        if (!snap.exists()) return;

        const poll = snap.data()['poll'] as ChatMessage['poll'];
        if (!poll) return;

        const updatedOptions = poll.options.map((opt) => {
            const votes = Array.isArray(opt.votes) ? [...opt.votes] : [];
            const hasVoted = votes.includes(uid);
            if (opt.id === optionId) {
                return {
                    ...opt,
                    votes: hasVoted ? votes.filter((v) => v !== uid) : [...votes, uid],
                };
            }
            if (!poll.allowMultiple && hasVoted) {
                return { ...opt, votes: votes.filter((v) => v !== uid) };
            }
            return { ...opt, votes };
        });

        await updateDoc(msgRef, { 'poll.options': updatedOptions });
    }

    async toggleEventGoing(chatId: string, messageId: string, uid: string): Promise<void> {
        const msgRef = doc(firestoreDb, 'chats', chatId, 'messages', messageId);
        const snap = await getDoc(msgRef);
        if (!snap.exists()) return;

        const event = snap.data()['event'] as ChatMessage['event'];
        if (!event) return;

        const going = Array.isArray(event.going) ? [...event.going] : [];
        const updated = going.includes(uid) ? going.filter((v) => v !== uid) : [...going, uid];
        await updateDoc(msgRef, { 'event.going': updated });
    }

    async markChatAsDelivered(chatId: string, myUid: string): Promise<void> {
        const parentCollection = chatId.includes('_') ? 'chats' : 'groups';
        await updateDoc(doc(firestoreDb, parentCollection, chatId), {
            lastMessageStatus: 'delivered',
        }).catch(() => { });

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