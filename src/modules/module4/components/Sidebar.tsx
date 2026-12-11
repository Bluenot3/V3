import React from 'react';
import type { Section } from '../../../types';
import StickySectionNavCard from '../../../components/vanguard/StickySectionNavCard';
import { BookOpenIcon } from './icons/BookOpenIcon';
import { CubeTransparentIcon } from './icons/CubeTransparentIcon';
import { SparklesIcon } from './icons/SparklesIcon';

const iconMap: Record<string, React.FC<{ className?: string }>> = {
    BookOpen: BookOpenIcon,
    CubeTransparent: CubeTransparentIcon,
    Sparkles: SparklesIcon,
    default: CubeTransparentIcon,
};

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
                moduleLabel="Module 4"
                moduleNumber={4}
                accentClassName="from-amber-500 via-orange-500 to-rose-500"
                activeAccentClassName="from-amber-600 via-orange-600 to-rose-600"
                onNavigate={onNavigate}
                canNavigate={canNavigate}
                renderIcon={(section, isActive) => {
                    const IconComponent = section.icon ? (iconMap[section.icon] ?? iconMap.default) : iconMap.default;
                    return <IconComponent className={`h-4 w-4 ${isActive ? 'text-white' : ''}`} />;
                }}
            />
        </aside>
    );
};

export default Sidebar;
