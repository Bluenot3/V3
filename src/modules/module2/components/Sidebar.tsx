import React from 'react';
import type { Section } from '../types';
import StickySectionNavCard from '../../../components/vanguard/StickySectionNavCard';

interface SidebarProps {
    sections: Section[];
    activeSection: string;
    completedSections: string[];
    onNavigate: (id: string) => void;
    canNavigate: (id: string) => boolean;
}

const Sidebar: React.FC<SidebarProps> = ({ sections, activeSection, completedSections, onNavigate, canNavigate }) => {

    return (
        <aside className="lg:self-start">
            <StickySectionNavCard
                sections={sections}
                activeSection={activeSection}
                completedSections={completedSections}
                moduleLabel="Module 2"
                moduleNumber={2}
                accentClassName="from-sky-500 via-cyan-500 to-emerald-400"
                activeAccentClassName="from-sky-600 via-cyan-600 to-emerald-500"
                onNavigate={onNavigate}
                canNavigate={canNavigate}
            />
        </aside>
    );
};

export default React.memo(Sidebar);
