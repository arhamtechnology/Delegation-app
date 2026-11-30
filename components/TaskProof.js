'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icons';
import { Spinner } from './Loader';
import { Modal } from './UI';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatBytes, isImageFile, isProofFile, prepareProofFile, proofAccept, proofDocumentExtension, TASK_PROOF_RETENTION_DAYS } from '../modules/work/proof-image.mjs';
import { completeTarget, signedProofUrl, uploadProof } from '../modules/work/task-proofs';

// Thumbnail for a stored proof screenshot, or a file tile for a document. A null path means the 30-day cleanup already removed it.
export function ProofThumb({ path, className }) {
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    if (path) signedProofUrl(path).then((signed) => { if (active) { setUrl(signed); setFailed(!signed); } }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [path]);

  const box = cn('flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted text-center text-[11.5px] leading-tight text-muted-foreground', className);
  if (!path) return <span className={box} title={`Screenshots are kept for ${TASK_PROOF_RETENTION_DAYS} days`}>Removed after {TASK_PROOF_RETENTION_DAYS} days</span>;
  if (failed) return <span className={box}>Unavailable</span>;
  if (!url) return <span className={box}><Spinner size={14} /></span>;
  const documentExtension = proofDocumentExtension(path);
  if (documentExtension) return <a href={url} target="_blank" rel="noreferrer" className={cn(box, 'flex-col gap-1 font-medium uppercase text-brand hover:ring-2 hover:ring-brand/30')} aria-label={`Open proof ${documentExtension.toUpperCase()} file`}><Icon name="paperclip" size={18} />{documentExtension}</a>;
  // eslint-disable-next-line @next/next/no-img-element -- short-lived signed Storage URL; next/image would need the host allow-listed
  return <a href={url} target="_blank" rel="noreferrer" className={cn(box, 'hover:ring-2 hover:ring-brand/30')} aria-label="Open proof screenshot"><img src={url} alt="Proof screenshot" className="size-full object-cover object-top" loading="lazy" /></a>;
}

// Lets directors and the EA switch proof between mandatory and optional on an existing task or checklist.
export function ProofRequirementSelect({ value, onChange, saving, label = 'Proof requirement' }) {
  return <span className="inline-flex items-center gap-1.5">
    <select aria-label={label} className="h-7 rounded-md border border-border bg-background px-1.5 text-[13.5px] focus:border-brand focus:outline-none" value={value ? 'mandatory' : 'optional'} disabled={saving} onChange={(event) => onChange(event.target.value === 'mandatory')}>
      <option value="mandatory">Mandatory</option>
      <option value="optional">Optional</option>
    </select>
    {saving && <Spinner size={12} />}
  </span>;
}

// Side-panel block for a task or checklist page: thumbnails plus an Add button.
export function ProofPanel({ proofs, onAdd, hint }) {
  return <div className="grid gap-2 p-3">
    <div className="flex items-center justify-between gap-2"><h2 className="text-[14px] font-semibold text-foreground">Proof screenshots</h2><Button type="button" variant="outline" size="sm" className="h-8 gap-1.5" onClick={onAdd}><Icon name="upload" size={14} />Add</Button></div>
    {proofs.length
      ? <div className="flex flex-wrap gap-2">{proofs.map((proof) => <ProofThumb key={proof.id} path={proof.proof_url} />)}</div>
      : <p className="text-[13.5px] text-muted-foreground">{hint || 'Optional. Add a screenshot to show the work is done.'}</p>}
  </div>;
}

// Shown after a one-tap completion in a list, offering to attach a screenshot.
export function ProofPrompt({ target, onAdd, onDismiss }) {
  if (!target) return null;
  return <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[14px] text-emerald-800" role="status">
    <Icon name="checkCircle" size={15} /><span className="min-w-0 flex-1 truncate">“{target.title}” completed.</span>
    <button type="button" className="inline-flex items-center gap-1 font-medium text-brand hover:underline" onClick={onAdd}><Icon name="upload" size={14} />Add proof screenshot</button>
    <button type="button" aria-label="Dismiss" onClick={onDismiss}><Icon name="close" size={14} /></button>
  </div>;
}

function proofFrom(items) {
  for (const item of items || []) {
    const file = item.kind === 'file' ? item.getAsFile() : item;
    if (isProofFile(file)) return file;
  }
  return null;
}

// Pick, paste (Ctrl/⌘+V) or drop a screenshot or document; images are shrunk to WebP, documents upload as they are.
// target: { kind: 'task' | 'checklist', id, title }.
// mode 'complete': marks the item done, with or without a screenshot (only with one when `required`).
// mode 'attach': only uploads.
export function ProofDialog({ target, mode = 'complete', required = false, onClose, onDone }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [step, setStep] = useState('');
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);
  const savedProof = useRef(null); // set once the upload succeeds, so a retry only re-runs completion
  const shown = useRef({ target, mode, required }); // keeps the text steady while the dialog animates closed
  if (target) shown.current = { target, mode, required };
  const open = Boolean(target);
  const busy = Boolean(step);

  useEffect(() => {
    if (!open) { setFile(null); setStep(''); setError(''); savedProof.current = null; }
  }, [open]);

  useEffect(() => {
    if (!file || !isImageFile(file)) { setPreview(null); return undefined; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!open) return undefined;
    function onPaste(event) {
      const pasted = proofFrom(event.clipboardData?.items);
      if (pasted && !busy) { event.preventDefault(); setError(''); savedProof.current = null; setFile(pasted); }
    }
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [open, busy]);

  // A file dropped beside the drop zone would otherwise make the browser open it and leave the app.
  useEffect(() => {
    if (!open) return undefined;
    const block = (event) => event.preventDefault();
    document.addEventListener('dragover', block);
    document.addEventListener('drop', block);
    return () => { document.removeEventListener('dragover', block); document.removeEventListener('drop', block); };
  }, [open]);

  function choose(chosen) {
    setError('');
    if (!chosen) return;
    if (!isProofFile(chosen)) { setError('Choose a screenshot, photo, PDF, Word, Excel or RTF file.'); return; }
    savedProof.current = null;
    setFile(chosen);
  }

  async function submit({ withScreenshot }) {
    if (busy || (withScreenshot && !file)) return;
    setError('');
    try {
      if (withScreenshot && !savedProof.current) {
        setStep('Optimising…');
        const optimised = await prepareProofFile(file);
        setStep('Uploading…');
        const { update, error: uploadError } = await uploadProof(target, optimised);
        if (uploadError) throw new Error(uploadError.message);
        savedProof.current = update;
      }
      if (mode === 'complete') {
        setStep('Completing…');
        const { error: completeError } = await completeTarget(target);
        if (completeError) throw new Error(savedProof.current ? `The screenshot was saved, but the item could not be completed: ${completeError.message}` : completeError.message);
      }
      setStep('');
      onDone?.({ update: savedProof.current, completed: mode === 'complete' });
    } catch (submitError) {
      setStep('');
      setError(submitError.message || 'Something went wrong. Please try again.');
    }
  }

  const completing = shown.current.mode === 'complete';
  const mustAdd = completing && shown.current.required;
  const title = shown.current.target?.title;
  const description = !completing ? `Attach a screenshot to “${title}”.` : mustAdd ? `Proof is mandatory for “${title}”. Add a screenshot showing the work is done.` : `Add a screenshot showing “${title}” is done. It is optional.`;
  return <Modal open={open} title={mustAdd ? 'Proof needed to complete' : completing ? 'Complete with proof' : 'Add proof screenshot'} description={description} onClose={() => { if (!busy) onClose(); }}>
    <div className="grid gap-3">
      <input ref={inputRef} type="file" accept={proofAccept} className="sr-only" tabIndex={-1} onChange={(event) => { choose(event.target.files?.[0]); event.target.value = ''; }} />
      <button
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
        onDrop={(event) => { event.preventDefault(); setDragging(false); choose(proofFrom(event.dataTransfer?.files)); }}
        className={cn('grid min-h-40 place-items-center gap-2 rounded-lg border-2 border-dashed border-border bg-muted/40 p-3 text-center transition-colors hover:border-brand/50 hover:bg-brand/5', dragging && 'border-brand bg-brand/5')}
      >
        {preview
          // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
          ? <img src={preview} alt="Selected screenshot" className="max-h-64 max-w-full rounded-md object-contain" />
          : file ? <span className="grid justify-items-center gap-1.5 text-[14px] font-medium text-foreground"><Icon name="paperclip" size={22} className="text-brand" /><span className="max-w-full truncate">{file.name}</span></span>
          : <span className="grid justify-items-center gap-1.5 text-[14px] text-muted-foreground"><Icon name="upload" size={22} className="text-brand" /><span className="font-medium text-foreground">Choose a screenshot or document</span><span className="max-sm:hidden">or paste it with Ctrl/⌘ + V, or drop it here</span><span className="sm:hidden">from your gallery or camera</span></span>}
      </button>
      {file && <div className="flex items-center justify-between gap-2 text-[13px] text-muted-foreground"><span className="truncate">{file.name || 'Pasted screenshot'} · {formatBytes(file.size)}</span><button type="button" className="shrink-0 font-medium text-brand hover:underline disabled:opacity-50" disabled={busy} onClick={() => inputRef.current?.click()}>Change</button></div>}
      <p className="text-[12.5px] text-muted-foreground">Images are compressed before upload. PDF, Word, Excel and RTF files (up to 10 MB) upload as they are. All are deleted after {TASK_PROOF_RETENTION_DAYS} days.</p>
      {error && <div className="form-error" role="alert"><Icon name="warning" size={16} />{error}</div>}
      <div className="modal-actions flex-wrap">
        <button className="button button-ghost" type="button" disabled={busy} onClick={onClose}>Cancel</button>
        {completing && !mustAdd && !file && <Button type="button" variant="outline" disabled={busy} onClick={() => submit({ withScreenshot: false })}>Complete without screenshot</Button>}
        <Button type="button" disabled={!file || busy} onClick={() => submit({ withScreenshot: true })}>{busy ? <><Spinner />{step}</> : completing ? <><Icon name="check" size={15} />Upload & complete</> : <><Icon name="upload" size={15} />Upload</>}</Button>
      </div>
    </div>
  </Modal>;
}
