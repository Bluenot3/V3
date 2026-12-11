import React from 'react';
import GuidedModuleCard from '../../../components/vanguard/GuidedModuleCard';
import type { ModuleExperience } from '../../../hooks/useModuleExperience';
import type { Section } from '../types';
import SectionRenderer from './SectionRenderer';

interface MainContentProps {
    sections: Section[];
    experience: ModuleExperience<Section>;
}

const moduleHighlights = [
    'Reasoning loops and tool use',
    'Memory, orchestration, and security',
    'Shipping useful automation systems',
];

const MainContent: React.FC<MainContentProps> = ({ sections, experience }) => {
    const overviewParagraph = sections.find((s) => s.id === 'overview')?.content
        .find((item) => item.type === 'paragraph')?.content;

    return (
        <div className="pb-6 sm:py-8">
            {/* Module intro header */}
            <header className="mb-10 hidden sm:block overflow-hidden rounded-[1.5rem] border border-sky-400/20 bg-[linear-gradient(145deg,rgba(6,11,24,0.94)_0%,rgba(13,22,42,0.9)_60%,rgba(7,14,30,0.94)_100%)] p-6 shadow-[0_24px_55px_rgba(2,6,23,0.42)] backdrop-blur-xl md:p-8">
                <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center rounded-full border border-sky-400/25 bg-sky-400/[0.10] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.28em] text-sky-200">
                        Build Layer
                    </span>
                    <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-300">
                        Module 2
                    </span>
                </div>
                <h1 className="mt-4 font-outfit text-4xl font-black tracking-tight text-slate-100 md:text-6xl md:leading-[1.02]">
                    Agent Systems that actually{' '}
                    <span className="bg-gradient-to-r from-sky-400 via-cyan-400 to-emerald-400 bg-clip-text text-transparent">
                        do work
                    </span>
                </h1>
                <p className="mt-4 max-w-3xl text-lg leading-8 text-slate-300">
                    {typeof overviewParagraph === 'string' ? overviewParagraph : ''}
                </p>
                <div className="mt-6 grid gap-3 md:grid-cols-3">
                    {moduleHighlights.map((highlight) => (
                        <div key={highlight} className="rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-4 backdrop-blur-sm">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-cyan-300">Capability</p>
                            <p className="mt-2 text-sm font-semibold leading-6 text-slate-100">{highlight}</p>
                        </div>
                    ))}
                </div>

                {/* Part 1 badge */}
                <div className="mt-7 flex items-center gap-3">
                    <div className="flex items-center gap-3 rounded-full border border-sky-400/20 bg-sky-400/[0.06] px-4 py-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.8)]" />
                        <span className="text-[11px] font-bold uppercase tracking-[0.32em] text-sky-300">Part 1 — Agentic Foundations &amp; Reasoning Systems</span>
                    </div>
                </div>
            </header>

            <GuidedModuleCard experience={experience} renderItem={(item, section, index, onActivityResult) => (
                <SectionRenderer item={item} section={section} itemIndex={index} onActivityResult={onActivityResult} />
            )} />
        </div>
    );
};

export default React.memo(MainContent);
