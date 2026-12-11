import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { firstIncompleteSection, sectionActivities, type GuidedSection } from '../services/guidedCourse';
import { useAuth } from './useAuth';

export type CourseModuleId = 1 | 2 | 3 | 4;

export const useModuleExperience = <TSection extends GuidedSection>({ moduleId, sections }: { moduleId: CourseModuleId; sections: TSection[] }) => {
    const { user, getModuleProgress, completeGuidedSection, completeGuidedInteraction } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();
    const readOnly = new URLSearchParams(location.search).get('admin_preview') === '1';
    const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
    const [showCompletionModal, setShowCompletionModal] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const savingRef = useRef(false);
    const mounted = useRef(false);
    const activeOwner = useRef(user?.email);
    activeOwner.current = user?.email;

    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);

    const moduleProgress = getModuleProgress(moduleId);
    const flattenedSections = useMemo(() => {
        const ordered: (TSection & { parentTitle?: string })[] = [];
        const addSections = (children: TSection[], parentTitle?: string) => {
            children.forEach((section) => {
                ordered.push({ ...section, parentTitle });
                if (section.subSections?.length) addSections(section.subSections as TSection[], section.title);
            });
        };
        addSections(sections);
        return ordered;
    }, [sections]);

    const completedIds = useMemo(() => new Set(moduleProgress.guidedCompletedSections ?? []), [moduleProgress.guidedCompletedSections]);
    const hasCertificate = Boolean(moduleProgress.certificateId);
    const completedSections = flattenedSections.filter((section) => hasCertificate || completedIds.has(section.id)).map((section) => section.id);
    const totalSections = flattenedSections.length;
    const lastAvailable = hasCertificate || readOnly ? totalSections - 1 : firstIncompleteSection(flattenedSections, completedIds);
    let requested = location.hash.slice(1);
    try { requested = decodeURIComponent(requested); } catch { requested = ''; }
    const requestedIndex = flattenedSections.findIndex((section) => section.id === requested);
    const activeIndex = requestedIndex >= 0 && requestedIndex <= lastAvailable ? requestedIndex : readOnly ? 0 : lastAvailable;
    const active = flattenedSections[activeIndex];
    const activeSection = active?.id ?? '';
    const isModuleComplete = totalSections > 0 && completedSections.length === totalSections;
    const guidedActivities = moduleProgress.guidedCompletedInteractives ?? [];

    const activities = active ? sectionActivities(active) : [];
    const activityComplete = (activityId: string) => guidedActivities.includes(activityId);
    const activitiesComplete = activities.every((activity) => activityComplete(activity.id));
    const sectionCompleted = hasCertificate || readOnly || completedIds.has(activeSection);

    function canNavigate(sectionId: string) {
        const index = flattenedSections.findIndex((section) => section.id === sectionId);
        return index >= 0 && index <= lastAvailable;
    }

    function setSection(sectionId: string) {
        navigate({ pathname: location.pathname, search: location.search, hash: '#' + encodeURIComponent(sectionId) }, { replace: true, preventScrollReset: true });
    }

    function goToSection(sectionId: string) {
        if (savingRef.current || !canNavigate(sectionId)) return;
        setSaveError(null);
        setSection(sectionId);
    }

    useEffect(() => {
        if (!activeSection || !requested || requested === activeSection) return;
        setSection(activeSection);
    }, [activeSection, requested]);

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault();
                setIsCommandPaletteOpen((previous) => !previous);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    async function advance() {
        if (!user || !active || savingRef.current || (!sectionCompleted && !activitiesComplete)) return;
        const owner = user.email;
        const next = flattenedSections[activeIndex + 1];
        savingRef.current = true;
        setSaving(true);
        setSaveError(null);
        try {
            if (!sectionCompleted) await completeGuidedSection(moduleId, active.id);
            if (!mounted.current || activeOwner.current !== owner) return;
            if (next) setSection(next.id);
            else if (!hasCertificate && !readOnly) setShowCompletionModal(true);
        } catch (error) {
            if (mounted.current && activeOwner.current === owner) {
                setSaveError(error instanceof Error ? error.message : 'Course progress could not be saved. Try again.');
            }
        } finally {
            savingRef.current = false;
            if (mounted.current) setSaving(false);
        }
    }

    return {
        user, moduleId, active, activeSection, activeIndex, totalSections, completedSections,
        previousSection: flattenedSections[activeIndex - 1]?.id,
        nextSection: flattenedSections[activeIndex + 1]?.id,
        isModuleComplete, hasCertificate, readOnly, isCommandPaletteOpen, setIsCommandPaletteOpen,
        showCompletionModal, setShowCompletionModal, canNavigate, goToSection, saving, saveError,
        sectionCompleted, activitiesComplete, activityComplete, advance, flattenedSections,
        saveReflection: (id: string) => completeGuidedInteraction(moduleId, id),
    };
};

export type ModuleExperience<TSection extends GuidedSection> = ReturnType<typeof useModuleExperience<TSection>>;
