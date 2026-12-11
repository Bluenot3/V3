import React, { Suspense } from 'react';
import CompletionModal from '../components/CompletionModal';
import VanguardModuleFrame from '../components/vanguard/VanguardModuleFrame';
import { useModuleExperience } from '../hooks/useModuleExperience';

import { curriculumData } from '../modules/module4/data/curriculumData';
import Header from '../modules/module4/components/Header';
import Sidebar from '../modules/module4/components/Sidebar';
import MainContent from '../modules/module4/components/MainContent';
import ScrollProgressBar from '../modules/module4/components/ScrollProgressBar';
import ModuleFooter from '../components/vanguard/ModuleFooter';
import CommandPalette from '../modules/module3/components/CommandPalette';
import CompletionCelebration from '../modules/module3/components/CompletionCelebration';

const GeminiChat = React.lazy(() => import('../modules/module4/components/GeminiChat'));

const MODULE_ID = 4;

class Module4ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean; error: Error | null }> {
    constructor(props: { children: React.ReactNode }) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error: Error) {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
        console.error('Module 4 Crash:', error, errorInfo);
    }

    render() {
        if (this.state.hasError) {
            return (
                <div className="min-h-screen bg-red-50 p-8 font-mono text-red-900">
                    <h1 className="mb-4 text-2xl font-bold">Module 4 Crashed</h1>
                    <div className="max-h-[50vh] overflow-auto rounded border border-red-200 bg-white p-4">
                        <p className="font-bold text-red-600">{this.state.error?.toString()}</p>
                        <pre className="mt-2 text-xs text-slate-500">{this.state.error?.stack}</pre>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}

const Module4Page: React.FC = () => {
    const experience = useModuleExperience({ moduleId: MODULE_ID, sections: curriculumData.sections });
    const {
        user, activeSection, completedSections, totalSections, isCommandPaletteOpen, setIsCommandPaletteOpen,
        isModuleComplete, showCompletionModal, setShowCompletionModal, canNavigate, goToSection, flattenedSections,
    } = experience;

    if (!user) {
        return null;
    }

    return (
        <Module4ErrorBoundary>
            <VanguardModuleFrame
                moduleNumber={MODULE_ID}
                title="AI Systems Mastery & Professional Integration"
                subtitle="Move from builder to operator by learning how to evaluate, govern, secure, and scale AI systems that can survive real users, real data, and real accountability."
                accentClassName="from-amber-500 via-orange-500 to-rose-500"
                chipLabels={['MLOps thinking', 'Governance', 'Production readiness']}
                completedSections={completedSections.length}
                totalSections={totalSections}
                header={(
                    <>
                        <ScrollProgressBar />
                        <Header
                            onCommandPaletteToggle={() => setIsCommandPaletteOpen(true)}
                            completedSections={completedSections.length}
                            totalSections={totalSections}
                        />
                    </>
                )}
                sidebar={<Sidebar sections={curriculumData.sections} activeSection={activeSection} completedSections={completedSections} canNavigate={canNavigate} onNavigate={goToSection} />}
                footer={<ModuleFooter currentModule={MODULE_ID} allowNext={isModuleComplete} />}
            >
                <MainContent sections={curriculumData.sections} experience={experience} />
            </VanguardModuleFrame>
            {!experience.readOnly && <Suspense fallback={null}><GeminiChat /></Suspense>}
            <CommandPalette
                isOpen={isCommandPaletteOpen}
                onClose={() => setIsCommandPaletteOpen(false)}
                sections={flattenedSections.filter((section) => canNavigate(section.id))}
                onNavigate={goToSection}
            />
            {showCompletionModal && <CompletionCelebration />}
            {showCompletionModal && (
                <CompletionModal
                    moduleId={MODULE_ID}
                    totalSections={totalSections}
                    moduleName="AI Systems Mastery & Professional Integration"
                    onClose={() => setShowCompletionModal(false)}
                />
            )}
        </Module4ErrorBoundary>
    );
};

export default Module4Page;
