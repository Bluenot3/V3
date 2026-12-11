import React, { Suspense } from 'react';
import CompletionModal from '../components/CompletionModal';
import VanguardModuleFrame from '../components/vanguard/VanguardModuleFrame';
import { useModuleExperience } from '../hooks/useModuleExperience';

import { curriculumData } from '../modules/module2/data/curriculumData';
import Header from '../modules/module2/components/Header';
import Sidebar from '../modules/module2/components/Sidebar';
import MainContent from '../modules/module2/components/MainContent';
import ScrollProgressBar from '../modules/module2/components/ScrollProgressBar';
import ModuleFooter from '../components/vanguard/ModuleFooter';
import CommandPalette from '../modules/module1/components/CommandPalette';
import CompletionCelebration from '../modules/module1/components/CompletionCelebration';

const GeminiChat = React.lazy(() => import('../modules/module2/components/GeminiChat'));

class Module2ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean; error: Error | null }> {
    constructor(props: { children: React.ReactNode }) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error: Error) {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
        console.error('Module 2 Crash:', error, errorInfo);
    }

    render() {
        if (this.state.hasError) {
            return (
                <div className="min-h-screen bg-red-50 p-8 font-mono text-red-900">
                    <h1 className="mb-4 text-2xl font-bold">Module 2 Crashed</h1>
                    <div className="max-h-[50vh] overflow-auto rounded border border-red-200 bg-white p-4">
                        <p className="font-bold text-red-600">{this.state.error?.toString()}</p>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}

const MODULE_ID = 2;

const Module2Page: React.FC = () => {
    const experience = useModuleExperience({ moduleId: MODULE_ID, sections: curriculumData.sections });
    const {
        user, activeSection, completedSections, totalSections, isCommandPaletteOpen, setIsCommandPaletteOpen,
        isModuleComplete, showCompletionModal, setShowCompletionModal, canNavigate, goToSection, flattenedSections,
    } = experience;

    if (!user) {
        return null;
    }

    return (
        <Module2ErrorBoundary>
            <VanguardModuleFrame
                moduleNumber={MODULE_ID}
                title="Agents & Automation Frameworks"
                subtitle="Turn model outputs into real systems by learning agent design, tool usage, orchestration, memory, security, and the delivery patterns behind useful AI automation."
                accentClassName="from-sky-500 via-cyan-500 to-emerald-400"
                chipLabels={['Agents', 'Automation', 'API-backed workflows']}
                completedSections={completedSections.length}
                totalSections={totalSections}
                bleed={false}
                header={(
                    <>
                        <ScrollProgressBar />
                        <Header />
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
                sections={flattenedSections as any}
            />
            {showCompletionModal && <CompletionCelebration />}
            {showCompletionModal && (
                <CompletionModal
                    moduleId={MODULE_ID}
                    totalSections={totalSections}
                    moduleName="Agents & Automation Frameworks"
                    onClose={() => setShowCompletionModal(false)}
                />
            )}
        </Module2ErrorBoundary>
    );
};

export default Module2Page;
