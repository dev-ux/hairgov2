import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Envoi multipart (fichiers) via XMLHttpRequest.
 *
 * Depuis Expo SDK 58, `fetch` est remplacé par `expo/fetch`, qui ne sait pas
 * envoyer les fichiers React Native `{ uri, name, type }` dans un FormData :
 * la requête échoue avant même de partir. XMLHttpRequest, lui, les gère.
 */
export type UploadResult<T = any> = { ok: boolean; status: number; data: T };

export const sendMultipart = async <T = any>(
  url: string,
  form: FormData,
  method: 'POST' | 'PUT' | 'PATCH' = 'POST',
  timeoutMs = 60000,
): Promise<UploadResult<T>> => {
  const token = await AsyncStorage.getItem('userToken');

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    xhr.timeout = timeoutMs;
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Accept', 'application/json');

    xhr.onload = () => {
      let data: any = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        data = {};
      }
      resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status, data });
    };
    xhr.onerror = () => reject(new Error('Connexion impossible. Vérifiez votre réseau et réessayez.'));
    xhr.ontimeout = () => reject(new Error('Le serveur met trop de temps à répondre. Réessayez.'));

    xhr.send(form as any);
  });
};

/** Message d'erreur lisible à partir d'une réponse de l'API. */
export const apiErrorMessage = (res: UploadResult, fallback: string) => {
  if (res.status === 502 || res.status === 503) return 'Le serveur démarre, réessayez dans quelques secondes.';
  if (res.status === 413) return 'La photo est trop lourde. Choisissez une image plus légère.';
  return res.data?.error?.message || res.data?.message || fallback;
};

/** Fichier image pour FormData, à partir d'une URI locale. */
export const imagePart = (uri: string, fallbackName = 'photo.jpg', mimeType?: string | null) => {
  const name = uri.split('/').pop() || fallbackName;
  const ext = (name.split('.').pop() || '').toLowerCase();
  const type = mimeType || (ext === 'png' ? 'image/png' : 'image/jpeg');
  return { uri, name: /\.(jpe?g|png)$/i.test(name) ? name : `${name}.jpg`, type } as any;
};
