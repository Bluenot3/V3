import React, { useRef, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import type { InteractiveComponentProps } from '../types';

export default function SaveGuidedAssessment({ moduleId, interactiveId }: InteractiveComponentProps) {
    const { getModuleProgress, completeGuidedInteraction } = useAuth();
    const savingRef = useRef(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    if (!moduleId) return null;
    const completed = getModuleProgress(moduleId).guidedCompletedInteractives?.includes(interactiveId);

    async function save() {
        if (!moduleId || completed || savingRef.current) return;
        savingRef.current = true;
        setSaving(true);
        setError(null);
        try {
            await completeGuidedInteraction(moduleId, interactiveId);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'The assessment could not be saved. Try again.');
        } finally {
            savingRef.current = false;
            setSaving(false);
        }
    }

    if (completed) return <p role="status" className="mt-4 text-sm font-semibold text-green-700 dark:text-emerald-300">Assessment result saved</p>;
    return (
        <div className="mt-4">
            <button type="button" disabled={saving} onClick={() => void save()} className="min-h-11 rounded-xl bg-cyan-200 px-4 text-sm font-bold text-slate-950 hover:bg-cyan-100 disabled:opacity-50">
                {saving ? 'Saving…' : 'Save assessment result'}
            </button>
            {error && <p role="alert" className="mt-2 rounded-lg bg-rose-950 p-2 text-sm text-rose-100">{error}</p>}
        </div>
    );
}
