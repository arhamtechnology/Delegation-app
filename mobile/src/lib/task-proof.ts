import type { DocumentPickerAsset } from 'expo-document-picker';
import { EncodingType, getInfoAsync, readAsStringAsync } from 'expo-file-system';
import { decode } from 'base64-arraybuffer';
import { supabase } from './supabase';

const proofTypes = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  rtf: 'application/rtf',
};

export const proofMimeTypes = [...new Set(Object.values(proofTypes))];

export async function uploadTaskProof(taskId: string, authorId: string, asset: DocumentPickerAsset) {
  const extension = asset.name.split('.').pop()?.toLowerCase();
  if (!extension || !Object.prototype.hasOwnProperty.call(proofTypes, extension)) {
    throw new Error('Choose a PNG, JPEG, WebP, PDF, Word, Excel, or RTF file.');
  }

  const contentType = proofTypes[extension as keyof typeof proofTypes];
  const info = asset.file ?? await getInfoAsync(asset.uri);
  const size = 'size' in info ? info.size : 0;
  if (!size || size > 10 * 1024 * 1024) {
    throw new Error(size ? 'Choose a file up to 10 MB.' : 'The selected file is empty or could not be read.');
  }

  const body = asset.file
    ? await asset.file.arrayBuffer()
    : decode(await readAsStringAsync(asset.uri, { encoding: EncodingType.Base64 }));
  const path = `${taskId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;
  const { error: uploadError } = await supabase.storage.from('task-proofs').upload(path, body, { contentType });
  if (uploadError) throw new Error(uploadError.message);

  const { error } = await supabase.from('task_updates').insert({
    task_id: taskId,
    author_user_id: authorId,
    update_type: 'proof',
    remark: 'Proof added',
    proof_url: path,
  });
  if (error) throw new Error('The file uploaded but could not be attached. Please try again.');
}
