import { Injectable } from '@angular/core';

@Injectable({
    providedIn: 'root',
})
export class Drive {
    // Remets ton URL complète se terminant par /exec
    private scriptUrl = 'https://script.google.com/macros/s/AKfycbyh5bI9ZPkCSjobsGxKU_c9Xc7Z7skOHj6qtNiRRYHbVNC8Xqv3i8Wk7ngDwawkSuB96g/exec';

    async createUserFolder(uid: string, username: string, email: string): Promise<string | null> {
        const response = await fetch(this.scriptUrl, {
            method: 'POST',
            redirect: 'follow',
            headers: {
                'Content-Type': 'text/plain;charset=utf-8',
            },
            body: JSON.stringify({
                action: 'createUserFolder',
                uid,
                username,
                email,
            }),
        });

        const result = await response.json();
        console.log('Réponse Drive createUserFolder:', result);
        return result.success ? result.folderId : null;
    }

    async uploadFile(
        folderId: string,
        subFolder: 'Profil' | 'Medias' | 'Vocaux' | 'Documents',
        file: File
    ): Promise<{ fileId: string; url: string } | null> {
        const isImage = file.type.startsWith('image/');
        const base64 = isImage
            ? await this.compressImageToBase64(file, 600, 0.75)
            : await this.fileToBase64(file);

        const mimeType = isImage ? 'image/jpeg' : file.type;
        const fileName = isImage
            ? `${Date.now()}_${file.name.replace(/\.[^.]+$/, '')}.jpg`
            : `${Date.now()}_${file.name}`;

        const response = await fetch(this.scriptUrl, {
            method: 'POST',
            redirect: 'follow',
            headers: {
                'Content-Type': 'text/plain;charset=utf-8',
            },
            body: JSON.stringify({
                action: 'uploadFile',
                folderId,
                subFolder,
                fileName,
                mimeType,
                base64,
            }),
        });

        const result = await response.json();
        console.log('Réponse Drive uploadFile:', result);
        if (result.success && subFolder === 'Vocaux' && result.fileId) {
            this.audioCache.set(result.fileId, URL.createObjectURL(file));
        }

        // Dans uploadFile, juste avant le return :
        if (result.success && subFolder === 'Vocaux') {
            const localBlobUrl = URL.createObjectURL(file);
            if (result.fileId) this.audioCache.set(result.fileId, localBlobUrl);
            if (result.url) this.audioCache.set(result.url, localBlobUrl);
        }
        return result.success ? { fileId: result.fileId, url: result.url } : null;

    }

    async updateUserInfo(folderId: string, profile: Record<string, unknown>): Promise<boolean> {
        const response = await fetch(this.scriptUrl, {
            method: 'POST',
            redirect: 'follow',
            headers: {
                'Content-Type': 'text/plain;charset=utf-8',
            },
            body: JSON.stringify({
                action: 'updateUserInfo',
                folderId,
                profile,
            }),
        });

        const result = await response.json();
        return !!result.success;
    }

    private fileToBase64(file: File): Promise<string> {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = () => resolve((reader.result as string).split(',')[1]);
            reader.onerror = (err) => reject(err);
        });
    }

    private compressImageToBase64(
        file: File,
        maxSize = 600,
        quality = 0.75
    ): Promise<string> {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
                const img = new Image();
                img.onload = () => {
                    let { width, height } = img;
                    if (width > maxSize || height > maxSize) {
                        if (width > height) {
                            height = Math.round((height * maxSize) / width);
                            width = maxSize;
                        } else {
                            width = Math.round((width * maxSize) / height);
                            height = maxSize;
                        }
                    }
                    const canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;
                    const ctx = canvas.getContext('2d');
                    if (!ctx) return reject('Canvas indisponible');

                    ctx.drawImage(img, 0, 0, width, height);
                    const dataUrl = canvas.toDataURL('image/jpeg', quality);
                    resolve(dataUrl.split(',')[1]);
                };
                img.onerror = reject;
                img.src = reader.result as string;
            };
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    private audioCache = new Map<string, string>();

    async getAudioBlobUrl(urlOrId: string): Promise<string | null> {
        // 1. Vérifie le cache par URL complète OU par fileId
        if (this.audioCache.has(urlOrId)) {
            return this.audioCache.get(urlOrId)!;
        }
        const match = urlOrId.match(/(?:\/d\/|[?&]id=)([a-zA-Z0-9_-]+)/);
        const fileId = match?.[1] || urlOrId;

        if (this.audioCache.has(fileId)) {
            return this.audioCache.get(fileId)!;
        }

        try {
            const response = await fetch(this.scriptUrl, {
                method: 'POST',
                redirect: 'follow',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ action: 'getFile', fileId }),
            });
            const result = await response.json();
            console.log('Réponse Drive getFile:', {
                success: result.success,
                mimeType: result.mimeType,
                error: result.error,
                tailleBase64: result.base64?.length || 0,
            });

            if (!result.success || !result.base64) return null;

            // Force un type audio valide si Drive renvoie application/octet-stream
            const rawType: string = result.mimeType || '';
            const safeType =
                rawType.startsWith('audio/') || rawType === 'video/webm'
                    ? rawType
                    : 'audio/webm';

            const bytes = Uint8Array.from(atob(result.base64), (c) => c.charCodeAt(0));
            const blob = new Blob([bytes], { type: safeType });
            const blobUrl = URL.createObjectURL(blob);

            this.audioCache.set(fileId, blobUrl);
            this.audioCache.set(urlOrId, blobUrl);
            return blobUrl;
        } catch (err) {
            console.error('Erreur Drive getAudioBlobUrl:', err);
            return null;
        }
    }
}