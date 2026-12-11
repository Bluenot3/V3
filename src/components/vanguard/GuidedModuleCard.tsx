import React, { useEffect, useId, useRef, useState } from 'react';
import type { ModuleExperience } from '../../hooks/useModuleExperience';
import { getSectionActivity, type GuidedSection, type SectionActivity } from '../../services/guidedCourse';

type RenderItem<TSection extends GuidedSection> = (item: TSection['content'][number], section: TSection, index: number, onActivityResult?: () => void) => React.ReactNode;

function ActivityCard({
    activity, complete, reportedSuccess, onSave, children,
}: {
    activity: SectionActivity;
    complete: boolean;
    reportedSuccess: boolean;
    onSave: (id: string) => Promise<void>;
    children: React.ReactNode;
}) {
    const reflectionId = useId();
    const [reflection, setReflection] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const savingRef = useRef(false);

    async function save() {
        if (savingRef.current || complete) return;
        savingRef.current = true;
        setSaving(true);
        setError(null);
        try {
            await onSave(activity.id);
            setReflection('');
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'This activity could not be saved. Try again.');
        } finally {
            savingRef.current = false;
            setSaving(false);
        }
    }

    return (
        <div className="min-w-0">
            {children}
            {complete ? (
                <p role="status" className="rounded-xl border border-emerald-300/25 bg-emerald-400/10 px-4 py-3 text-sm font-semibold text-emerald-200">Activity complete</p>
            ) : activity.mode === 'assessment' ? (
                <p className="rounded-xl bg-white/5 px-4 py-3 text-sm text-slate-200">Pass this assessment and save the result to continue.</p>
            ) : (
                <div className="space-y-3 rounded-2xl border border-cyan-300/20 bg-slate-900 p-4">
                    {activity.mode === 'reflection' ? (
                        <>
                            <label htmlFor={reflectionId} className="block text-sm font-semibold text-cyan-100">What did you observe, and how would you apply it?</label>
                            <textarea id={reflectionId} value={reflection} onChange={(event) => setReflection(event.target.value)} rows={3} maxLength={1200} className="w-full rounded-xl border border-slate-500 bg-slate-950 px-3 py-2 text-sm text-slate-100" />
                            <p className="text-xs text-slate-300">Write at least 24 characters. Only the completion record is saved to your course progress.</p>
                        </>
                    ) : (
                        <p className="text-sm text-slate-200">{reportedSuccess ? 'Review your result, then save the activity.' : 'Run the activity and generate a result before saving.'}</p>
                    )}
                    <button
                        type="button"
                        disabled={saving || (activity.mode === 'reflection' ? reflection.trim().length < 24 : !reportedSuccess)}
                        onClick={() => void save()}
                        className="min-h-11 rounded-xl bg-cyan-200 px-4 text-sm font-bold text-slate-950 hover:bg-cyan-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {saving ? 'Saving…' : activity.mode === 'reflection' ? 'Mark practice reviewed' : 'Save activity result'}
                    </button>
                    {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
                </div>
            )}
        </div>
    );
}

function SectionBody<TSection extends GuidedSection>({ experience, renderItem }: { experience: ModuleExperience<TSection>; renderItem: RenderItem<TSection> }) {
    const [results, setResults] = useState<Set<string>>(() => new Set());
    const section = experience.active;
    if (!section) return null;
    return (
        <div className="mt-6 space-y-5">
            {section.content.map((item, index) => {
                if (experience.readOnly && item.type === "interactive") return <div key={index} inert>{renderItem(item, section, index)}</div>;
                const activity = getSectionActivity(item, section.id, index);
                if (!activity) return <React.Fragment key={index}>{renderItem(item, section, index)}</React.Fragment>;
                return (
                    <ActivityCard
                        key={activity.id}
                        activity={activity}
                        complete={experience.activityComplete(activity.id) || experience.hasCertificate}
                        reportedSuccess={results.has(activity.id)}
                        onSave={experience.saveReflection}
                    >
                        {renderItem(item, section, index, activity.mode === 'result' ? () => setResults((current) => new Set(current).add(activity.id)) : undefined)}
                    </ActivityCard>
                );
            })}
        </div>
    );
}

export default function GuidedModuleCard<TSection extends GuidedSection>({ experience, renderItem }: { experience: ModuleExperience<TSection>; renderItem: RenderItem<TSection> }) {
    const heading = useRef<HTMLHeadingElement>(null);
    const previousId = useRef(experience.activeSection);
    const hintId = useId();
    const { active, activeIndex, totalSections, previousSection, nextSection, hasCertificate, readOnly, saving, sectionCompleted } = experience;
    const blocked = !sectionCompleted && !experience.activitiesComplete;

    useEffect(() => {
        if (previousId.current === active?.id) return;
        previousId.current = active?.id ?? '';
        heading.current?.focus({ preventScroll: true });
        heading.current?.scrollIntoView({ block: 'start' });
    }, [active?.id]);

    if (!active) return null;
    return (
        <section id={active.id} aria-label="Current section" className="min-w-0 scroll-mt-28 overflow-hidden rounded-3xl border border-cyan-200/20 bg-slate-950 shadow-2xl">
            <div className="bg-gradient-to-r from-sky-950 via-slate-950 to-violet-950 p-5 sm:px-7">
                <p className="text-sm font-semibold text-cyan-100">Section {activeIndex + 1} of {totalSections}</p>
                <div aria-hidden="true" className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15">
                    <div className="h-full rounded-full bg-cyan-300" style={{ width: (100 * (activeIndex + 1) / totalSections) + '%' }} />
                </div>
            </div>
            <div className="min-w-0 break-words p-4 sm:px-7 sm:py-6">
                {readOnly && <p className="mb-3 text-sm font-medium text-cyan-200">Read-only course preview</p>}
                {active.parentTitle && <p className="text-sm font-medium text-cyan-200">{active.parentTitle}</p>}
                <h2 ref={heading} tabIndex={-1} className="scroll-mt-28 font-outfit text-2xl font-bold text-white sm:text-3xl">{active.title}</h2>
                <SectionBody key={active.id} experience={experience} renderItem={renderItem} />
                {experience.saveError && <p role="alert" className="mt-4 rounded-xl bg-rose-950 p-3 text-sm text-rose-100">{experience.saveError}</p>}
            </div>
            <nav aria-label="Section navigation" className="border-t border-white/10 px-4 py-4 sm:px-7">
                {blocked && <p id={hintId} className="mb-3 text-sm text-slate-200">Complete the activities on this card to continue.</p>}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <button type="button" disabled={!previousSection || saving} onClick={() => previousSection && experience.goToSection(previousSection)} className="min-h-11 rounded-xl border border-slate-500 px-3 text-sm font-semibold text-white disabled:opacity-40">Previous section</button>
                    {((!hasCertificate && !readOnly) || nextSection) && (
                        <button type="button" aria-describedby={blocked ? hintId : undefined} disabled={blocked || saving} onClick={() => void experience.advance()} className="min-h-11 rounded-xl bg-cyan-200 px-4 text-sm font-bold text-slate-950 hover:bg-cyan-100 disabled:cursor-not-allowed disabled:opacity-45">
                            {saving ? 'Saving…' : nextSection ? 'Continue' : 'Finish module'}
                        </button>
                    )}
                </div>
            </nav>
        </section>
    );
}
