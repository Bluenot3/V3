import React from 'react';
import GuidedModuleCard from '../../../components/vanguard/GuidedModuleCard';
import type { ModuleExperience } from '../../../hooks/useModuleExperience';
import SectionRenderer from './SectionRenderer';
import type { Section } from '../types';

interface MainContentProps {
    title: string;
    sections: Section[];
    experience: ModuleExperience<Section>;
}

const overviewPillars = [
    'How AI systems actually work',
    'What LLMs can and cannot do',
    'How to evaluate outputs responsibly',
];

const MainContent: React.FC<MainContentProps> = ({ title, sections, experience }) => {
    const overviewContent = sections.find((section) => section.id === 'overview')?.content[0]?.content;

    return (
        <div className="pb-6 sm:py-8">
            <header className="mb-10 hidden sm:block overflow-hidden rounded-[1.5rem] border border-zen-gold/30 bg-[linear-gradient(145deg,rgba(6,11,24,0.94)_0%,rgba(13,22,42,0.9)_60%,rgba(7,14,30,0.94)_100%)] p-6 shadow-[0_24px_55px_rgba(2,6,23,0.42)] backdrop-blur-xl md:p-8">
                <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center rounded-full border border-violet-400/25 bg-violet-400/[0.10] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.28em] text-violet-200">
                        Module Overview
                    </span>
                    <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-300">
                        Module 1
                    </span>
                </div>
                <h1 className="mt-5 text-4xl font-outfit font-black tracking-tight text-slate-100 md:text-6xl md:leading-[1.02]">
                    {title}
                </h1>
                <p className="mt-5 max-w-3xl text-lg leading-8 text-slate-300">
                    {typeof overviewContent === 'string' ? overviewContent : ''}
                </p>

                <div className="mt-6 grid gap-3 md:grid-cols-3">
                    {overviewPillars.map((pillar) => (
                        <div key={pillar} className="rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-4 backdrop-blur-sm">
                            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-violet-300">Focus</p>
                            <p className="mt-2 text-sm font-semibold leading-6 text-slate-100">{pillar}</p>
                        </div>
                    ))}
                </div>

                {/* Part 1 badge */}
                <div className="mt-7 flex items-center gap-3">
                    <div className="flex items-center gap-3 rounded-full border border-violet-400/20 bg-violet-400/[0.06] px-4 py-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-violet-400 shadow-[0_0_6px_rgba(167,139,250,0.8)]" />
                        <span className="text-[11px] font-bold uppercase tracking-[0.32em] text-violet-300">Part 1 — Foundations &amp; Model Behavior</span>
                    </div>
                </div>
            </header>

            <GuidedModuleCard experience={experience} renderItem={(item, section, index, onActivityResult) => (
                <SectionRenderer item={item} section={section} itemIndex={index} onActivityResult={onActivityResult} />
            )} />
        </div>
    );
};

export default MainContent;
