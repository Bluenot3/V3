type ActivityItem = { type: string; component?: string; interactiveId?: string };

export interface GuidedSection {
    id: string;
    title: string;
    content: ActivityItem[];
    subSections?: GuidedSection[];
}

const assessedLabs = new Set([
    'SectionQuiz',
    'FactCheckerSimulator',
    'DockerCommandQuiz',
]);

const resultLabs = new Set([
    'MemoryDecayLab',
    'ProfessionalEmailWriter',
]);

const introductoryLabs = new Set([
    'HeroIntro',
    'HeroIntroMod2',
    'HeroIntroMod3',
    'HeroIntroMod4',
    'FactOfTheDay',
]);

export type SectionActivity = {
    id: string;
    mode: 'assessment' | 'result' | 'reflection';
};

export function getSectionActivity(item: ActivityItem, sectionId: string, index: number): SectionActivity | null {
    if (item.type !== 'interactive' || !item.component || introductoryLabs.has(item.component)) return null;
    const originalId = item.interactiveId || sectionId;
    if (assessedLabs.has(item.component)) return { id: originalId, mode: 'assessment' };
    if (resultLabs.has(item.component)) return { id: originalId, mode: 'result' };
    return { id: 'review:' + sectionId + ':' + index, mode: 'reflection' };
}

export function sectionActivities(section: GuidedSection): SectionActivity[] {
    return section.content.flatMap((item, index) => {
        const activity = getSectionActivity(item, section.id, index);
        return activity ? [activity] : [];
    });
}

export function firstIncompleteSection<T extends { id: string }>(sections: T[], completed: ReadonlySet<string>) {
    const next = sections.findIndex((section) => !completed.has(section.id));
    return next >= 0 ? next : sections.length - 1;
}
