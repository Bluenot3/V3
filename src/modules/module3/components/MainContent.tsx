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

const signalCards = [
    'Capture and retrieve the right knowledge fast',
    'Design decisions with evidence, not guesswork',
    'Turn your workflow into a repeatable system',
];

const MainContent: React.FC<MainContentProps> = ({ title, sections, experience }) => {
    const overviewParagraph = sections.find((section) => section.id === 'overview')?.content
        .find((item) => item.type === 'paragraph')?.content;

    return (
        <div className="pb-6 sm:py-8">
            <header className="mb-10 hidden sm:block overflow-hidden rounded-[1.5rem] border border-emerald-400/20 bg-[linear-gradient(145deg,rgba(6,11,24,0.94)_0%,rgba(13,22,42,0.9)_60%,rgba(7,14,30,0.94)_100%)] p-6 shadow-[0_24px_55px_rgba(2,6,23,0.42)] backdrop-blur-xl md:p-8">
                <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center rounded-full border border-emerald-400/25 bg-emerald-400/[0.10] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-200">
                        Personal Intelligence
                    </span>
                    <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-300">
                        Module 3
                    </span>
                </div>
                <h1 className="mt-5 font-outfit text-4xl font-black tracking-tight text-slate-100 md:text-6xl md:leading-[1.02]">
                    <span className="bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 bg-clip-text text-transparent">
                        {title.replace(/^Module 3:\s*/, '') || 'Personal Intelligence & Cognitive Systems'}
                    </span>
                </h1>
                <p className="mt-5 max-w-3xl text-lg leading-8 text-slate-300">
                    {typeof overviewParagraph === 'string' ? overviewParagraph : ''}
                </p>

                <div className="mt-6 grid gap-3 md:grid-cols-3">
                    {signalCards.map((card) => (
                        <div key={card} className="rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-4 backdrop-blur-sm">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-emerald-300">Signal</p>
                            <p className="mt-2 text-sm font-semibold leading-6 text-slate-100">{card}</p>
                        </div>
                    ))}
                </div>

                {/* Part 1 badge */}
                <div className="mt-7 flex items-center gap-3">
                    <div className="flex items-center gap-3 rounded-full border border-emerald-400/20 bg-emerald-400/[0.06] px-4 py-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]" />
                        <span className="text-[11px] font-bold uppercase tracking-[0.32em] text-emerald-300">Part 1 — The Architecture of a Second Brain</span>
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
