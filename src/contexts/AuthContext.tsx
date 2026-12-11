import React, { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import type { ModuleProgress, SessionRecord, User } from '../types';
import { dal } from '../services/dal';

interface AuthContextType {
    user: User | null;
    loading: boolean;
    progressLoadError: string | null;
    retryProgressLoad: () => Promise<void>;
    isAuthenticated: boolean;
    login: (email: string, password: string) => Promise<void>;
    signup: (email: string, password: string) => Promise<{ requiresConfirmation: boolean }>;
    logout: () => Promise<void>;
    updateModuleProgress: (moduleId: 1 | 2 | 3 | 4, sectionId: string, type: 'section' | 'interactive') => void;
    completeGuidedSection: (moduleId: 1 | 2 | 3 | 4, sectionId: string) => Promise<void>;
    completeGuidedInteraction: (moduleId: 1 | 2 | 3 | 4, interactiveId: string) => Promise<void>;
    addPoints: (...args: [1 | 2 | 3 | 4, number] | [number]) => void;
    updateLastViewedSection: (moduleId: 1 | 2 | 3 | 4, sectionId: string) => void;
    resetModuleProgress: (moduleId: 1 | 2 | 3 | 4) => Promise<void>;
    resetProgress: () => Promise<void>;
    setModuleCertificate: (moduleId: 1 | 2 | 3 | 4, certId: string, hash: string) => void;
    setFinalCertification: (certId: string, hash: string) => void;
    getModuleProgress: (moduleId: 1 | 2 | 3 | 4) => ModuleProgress;
    startSession: (moduleId: number) => void;
    endSession: () => void;
    updateProgress: (sectionOrInteractiveId: string, type: 'section' | 'interactive') => void;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
type ProgressIdentity = { epoch: number; userId: string | null; preview: boolean };

const PREVIEW_USER_STORAGE_KEY = 'zenPreviewUser';
const PREVIEW_ACCESS_ENABLED = import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true';

const createDefaultModuleProgress = (): ModuleProgress => ({
    completedSections: [],
    completedInteractives: [],
    guidedCompletedSections: [],
    guidedCompletedInteractives: [],
    points: 0,
    startedAt: null,
    completedAt: null,
    lastViewedSection: 'overview',
    certificateId: null,
    certificateHash: null,
});

const createDefaultModules = (): User['modules'] => ({
    1: createDefaultModuleProgress(),
    2: createDefaultModuleProgress(),
    3: createDefaultModuleProgress(),
    4: createDefaultModuleProgress(),
});

const createPreviewUser = (): User => ({
    email: 'preview@zenai.world',
    name: 'ZEN Preview User',
    picture: 'https://api.dicebear.com/7.x/initials/svg?seed=ZEN',
    createdAt: new Date().toISOString(),
    totalPoints: 0,
    modules: createDefaultModules(),
    sessionHistory: [],
    finalCertificationId: null,
    finalCertificationHash: null,
});

const normalizeUser = (incomingUser: User): User => ({
    ...incomingUser,
    totalPoints: incomingUser.totalPoints ?? 0,
    sessionHistory: incomingUser.sessionHistory ?? [],
    modules: {
        1: incomingUser.modules?.[1] ?? createDefaultModuleProgress(),
        2: incomingUser.modules?.[2] ?? createDefaultModuleProgress(),
        3: incomingUser.modules?.[3] ?? createDefaultModuleProgress(),
        4: incomingUser.modules?.[4] ?? createDefaultModuleProgress(),
    },
    finalCertificationId: incomingUser.finalCertificationId ?? null,
    finalCertificationHash: incomingUser.finalCertificationHash ?? null,
});

const readPreviewUser = (): User => {
    if (typeof window === 'undefined') {
        return normalizeUser(createPreviewUser());
    }

    try {
        const stored = window.localStorage.getItem(PREVIEW_USER_STORAGE_KEY);
        if (!stored) {
            return normalizeUser(createPreviewUser());
        }

        return normalizeUser(JSON.parse(stored) as User);
    } catch (error) {
        console.warn('Failed to read preview user state. Resetting preview profile.', error);
        return normalizeUser(createPreviewUser());
    }
};

const persistPreviewUser = (user: User | null) => {
    if (typeof window === 'undefined' || !PREVIEW_ACCESS_ENABLED || !user) {
        return;
    }

    window.localStorage.setItem(PREVIEW_USER_STORAGE_KEY, JSON.stringify(user));
};

const getModuleIdFromPath = (pathname: string): 1 | 2 | 3 | 4 => {
    const match = pathname.match(/\/module\/([1-4])/);
    const parsed = Number(match?.[1]);

    if (parsed >= 1 && parsed <= 4) {
        return parsed as 1 | 2 | 3 | 4;
    }

    return 1;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const location = useLocation();
    const currentModuleId = getModuleIdFromPath(location.pathname);

    const [user, setUser] = useState<User | null>(() => (PREVIEW_ACCESS_ENABLED ? readPreviewUser() : null));
    const userRef = useRef(user);
    const identityRef = useRef({ epoch: 0, userId: null as string | null, preview: PREVIEW_ACCESS_ENABLED });
    const writesRef = useRef<Promise<void>>(Promise.resolve());
    const [progressLoadError, setProgressLoadError] = useState<string | null>(null);
    const progressLoadErrorRef = useRef<string | null>(null);
    const readOnlyPreviewRef = useRef(false);
    readOnlyPreviewRef.current = new URLSearchParams(location.search).get('admin_preview') === '1';
    const publishUser = useCallback((next: User | null) => {
        userRef.current = next;
        setUser(next);
    }, []);
    const [loading, setLoading] = useState(true);
    const [currentSession, setCurrentSession] = useState<{
        moduleId: number;
        startedAt: string;
        sectionsViewed: string[];
    } | null>(null);

    useEffect(() => {
        let mounted = true;

        if (PREVIEW_ACCESS_ENABLED) {
            if (!userRef.current) publishUser(readPreviewUser());
            setLoading(false);
        }

        const unsubscribe = dal.auth.onAuthStateChanged((incomingUser: User | null, incomingUserId?: string | null, loadError?: Error | null) => {
            if (!mounted) {
                return;
            }

            const nextUserId = incomingUserId ?? (incomingUser ? dal.auth.getUserId() : null);
            const sameOwner = nextUserId !== null && identityRef.current.userId === nextUserId && !identityRef.current.preview;
            const nextPreview = !incomingUser && !loadError && !nextUserId && PREVIEW_ACCESS_ENABLED;
            if (identityRef.current.userId !== nextUserId || identityRef.current.preview !== nextPreview) {
                identityRef.current = { epoch: identityRef.current.epoch + 1, userId: nextUserId, preview: nextPreview };
            }
            if (loadError) {
                progressLoadErrorRef.current = loadError.message;
                setProgressLoadError(loadError.message);
                if (!sameOwner) publishUser(null);
                setLoading(false);
                return;
            }
            progressLoadErrorRef.current = null;
            setProgressLoadError(null);
            if (incomingUser) {
                publishUser(normalizeUser(incomingUser));
            } else if (PREVIEW_ACCESS_ENABLED) {
                publishUser(readPreviewUser());
            } else {
                publishUser(null);
            }

            setLoading(false);
        });

        return () => {
            mounted = false;
            identityRef.current = { ...identityRef.current, epoch: identityRef.current.epoch + 1 };
            unsubscribe();
        };
    }, [publishUser]);

    const assertCurrentOwner = useCallback((identity: ProgressIdentity) => {
        if (readOnlyPreviewRef.current) throw new Error('Admin preview is read-only.');
        if (progressLoadErrorRef.current) throw new Error('Retry loading saved course progress before making changes.');
        const current = identityRef.current;
        if (current.epoch !== identity.epoch || current.userId !== identity.userId || current.preview !== identity.preview
            || !userRef.current || dal.auth.getUserId() !== identity.userId) {
            throw new Error('The signed-in account changed before progress could be saved.');
        }
        if (!identity.userId && !identity.preview) throw new Error('Sign in before saving course progress.');
    }, []);

    const enqueueWrite = useCallback((work: (identity: ProgressIdentity) => Promise<void>): Promise<void> => {
        const identity = { ...identityRef.current };
        const operation = writesRef.current.then(async () => {
            assertCurrentOwner(identity);
            await work(identity);
        });
        writesRef.current = operation.catch(() => undefined);
        return operation;
    }, [assertCurrentOwner]);

    const mutateUser = useCallback((updater: (prevUser: User) => User | null): Promise<void> =>
        enqueueWrite(async (identity) => {
            const previous = userRef.current!;
            const next = updater(previous);
            if (next === previous) return;
            publishUser(next);
            if (next && identity.preview) {
                persistPreviewUser(next);
            } else if (next && identity.userId) {
                await dal.user.updateUser(identity.userId, next);
            }
            assertCurrentOwner(identity);
        }), [assertCurrentOwner, enqueueWrite, publishUser]);

    const updateUserState = useCallback((updater: (prevUser: User) => User | null) => {
        void mutateUser(updater).catch(console.error);
    }, [mutateUser]);

    const completeGuided = useCallback((moduleId: 1 | 2 | 3 | 4, id: string, kind: 'section' | 'interactive') => {
        if (![1, 2, 3, 4].includes(moduleId) || !/^[A-Za-z0-9_.:-]{1,200}$/.test(id)) {
            return Promise.reject(new Error('A valid module and activity are required.'));
        }
        return enqueueWrite(async (identity) => {
            const previous = userRef.current!;
            const progress = previous.modules[moduleId] ?? createDefaultModuleProgress();
            const guidedKey = kind === 'section' ? 'guidedCompletedSections' : 'guidedCompletedInteractives';
            const legacyKey = kind === 'section' ? 'completedSections' : 'completedInteractives';
            if (progress[guidedKey]?.includes(id)) return;
            if (identity.userId) {
                const saved = await dal.user.completeGuidedProgress(identity.userId, moduleId, kind, id);
                assertCurrentOwner(identity);
                const latest = userRef.current!;
                publishUser({ ...latest, totalPoints: saved.totalPoints, modules: { ...latest.modules, [moduleId]: saved.progress } });
                return;
            }
            const addedPoints = kind === 'section' && !progress.completedSections.includes(id) ? 10 : 0;
            const next = {
                ...previous,
                totalPoints: previous.totalPoints + addedPoints,
                modules: {
                    ...previous.modules,
                    [moduleId]: {
                        ...progress,
                        [guidedKey]: [...new Set([...(progress[guidedKey] ?? []), id])],
                        [legacyKey]: kind === 'interactive' && id.startsWith('review:')
                            ? progress[legacyKey]
                            : [...new Set([...progress[legacyKey], id])],
                        points: progress.points + addedPoints,
                        startedAt: progress.startedAt ?? new Date().toISOString(),
                    },
                },
            };
            persistPreviewUser(next);
            assertCurrentOwner(identity);
            publishUser(next);
        });
    }, [assertCurrentOwner, enqueueWrite, publishUser]);

    const completeGuidedSection = useCallback((moduleId: 1 | 2 | 3 | 4, sectionId: string) =>
        completeGuided(moduleId, sectionId, 'section'), [completeGuided]);
    const completeGuidedInteraction = useCallback((moduleId: 1 | 2 | 3 | 4, interactiveId: string) =>
        completeGuided(moduleId, interactiveId, 'interactive'), [completeGuided]);

    const retryProgressLoad = useCallback(async () => {
        const identity = { ...identityRef.current };
        if (identity.preview) return;
        setLoading(true);
        try {
            const loaded = await dal.auth.loadCurrentUser();
            if (identityRef.current.epoch !== identity.epoch || loaded.userId !== identity.userId) {
                throw new Error('The signed-in account changed while loading progress.');
            }
            if (!loaded.user) throw new Error('Sign in before loading saved course progress.');
            progressLoadErrorRef.current = null;
            setProgressLoadError(null);
            publishUser(normalizeUser(loaded.user));
        } catch (cause) {
            if (identityRef.current.epoch === identity.epoch) {
                const message = cause instanceof Error ? cause.message : 'Saved course progress could not be loaded.';
                progressLoadErrorRef.current = message;
                setProgressLoadError(message);
            }
            throw cause;
        } finally {
            if (identityRef.current.epoch === identity.epoch) setLoading(false);
        }
    }, [publishUser]);

    const login = useCallback(async (email: string, password: string) => {
        try {
            await dal.auth.login(email, password);
            // Auth state change will be handled by onAuthStateChanged listener
        } catch (error) {
            throw error;
        }
    }, []);

    const signup = useCallback(async (email: string, password: string) => {
        return await dal.auth.signup(email, password);
    }, []);

    const updateModuleProgress = useCallback((
        moduleId: 1 | 2 | 3 | 4,
        id: string,
        type: 'section' | 'interactive'
    ) => {
        updateUserState((prevUser) => {
            const moduleProgress = { ...prevUser.modules[moduleId] };
            let updated = false;

            if (!moduleProgress.startedAt) {
                moduleProgress.startedAt = new Date().toISOString();
                updated = true;
            }

            if (type === 'section' && !moduleProgress.completedSections.includes(id)) {
                moduleProgress.completedSections = [...moduleProgress.completedSections, id];
                updated = true;
            }

            if (type === 'interactive' && !moduleProgress.completedInteractives.includes(id)) {
                moduleProgress.completedInteractives = [...moduleProgress.completedInteractives, id];
                updated = true;
            }

            if (!updated) {
                return prevUser;
            }

            if (currentSession) {
                setCurrentSession((previousSession) => previousSession ? {
                    ...previousSession,
                    sectionsViewed: [...new Set([...previousSession.sectionsViewed, id])],
                } : null);
            }

            return {
                ...prevUser,
                modules: {
                    ...prevUser.modules,
                    [moduleId]: moduleProgress,
                },
            };
        });
    }, [currentSession, updateUserState]);

    const applyPoints = useCallback((moduleId: 1 | 2 | 3 | 4, amount: number) => {
        updateUserState((prevUser) => {
            const moduleProgress = { ...prevUser.modules[moduleId] };
            moduleProgress.points += amount;

            document.dispatchEvent(new CustomEvent('pointsAdded', { detail: { amount } }));

            return {
                ...prevUser,
                totalPoints: prevUser.totalPoints + amount,
                modules: {
                    ...prevUser.modules,
                    [moduleId]: moduleProgress,
                },
            };
        });
    }, [updateUserState]);

    const addPoints = useCallback((...args: [1 | 2 | 3 | 4, number] | [number]) => {
        const moduleId = args.length === 1 ? currentModuleId : args[0];
        const amount = args.length === 1 ? args[0] : args[1];
        applyPoints(moduleId, amount);
    }, [applyPoints, currentModuleId]);

    const updateLastViewedSection = useCallback((moduleId: 1 | 2 | 3 | 4, sectionId: string) => {
        updateUserState((prevUser) => {
            if (prevUser.modules[moduleId].lastViewedSection === sectionId) {
                return prevUser;
            }

            return {
                ...prevUser,
                modules: {
                    ...prevUser.modules,
                    [moduleId]: {
                        ...prevUser.modules[moduleId],
                        lastViewedSection: sectionId,
                    },
                },
            };
        });
    }, [updateUserState]);

    const resetModuleProgress = useCallback((moduleId: 1 | 2 | 3 | 4) => {
        if (![1, 2, 3, 4].includes(moduleId)) return Promise.reject(new Error('A valid module is required.'));
        return enqueueWrite(async (identity) => {
            if (identity.userId) {
                const saved = await dal.user.completeGuidedProgress(identity.userId, moduleId, 'reset', 'confirmed-reset');
                assertCurrentOwner(identity);
                const latest = userRef.current!;
                publishUser({ ...latest, totalPoints: saved.totalPoints, modules: { ...latest.modules, [moduleId]: saved.progress } });
                return;
            }
            const previous = userRef.current!;
            const progress = previous.modules[moduleId];
            const next = {
                ...previous,
                totalPoints: Math.max(0, previous.totalPoints - Math.max(0, progress.points)),
                modules: {
                    ...previous.modules,
                    [moduleId]: {
                        ...createDefaultModuleProgress(),
                        completedAt: progress.completedAt,
                        certificateId: progress.certificateId,
                        certificateHash: progress.certificateHash,
                    },
                },
            };
            persistPreviewUser(next);
            assertCurrentOwner(identity);
            publishUser(next);
        });
    }, [assertCurrentOwner, enqueueWrite, publishUser]);

    const setModuleCertificate = useCallback((moduleId: 1 | 2 | 3 | 4, certId: string, hash: string) => {
        updateUserState((prevUser) => ({
            ...prevUser,
            modules: {
                ...prevUser.modules,
                [moduleId]: {
                    ...prevUser.modules[moduleId],
                    completedAt: new Date().toISOString(),
                    certificateId: certId,
                    certificateHash: hash,
                },
            },
        }));
    }, [updateUserState]);

    const setFinalCertification = useCallback((certId: string, hash: string) => {
        updateUserState((prevUser) => ({
            ...prevUser,
            finalCertificationId: certId,
            finalCertificationHash: hash,
        }));
    }, [updateUserState]);

    const getModuleProgress = useCallback((moduleId: 1 | 2 | 3 | 4): ModuleProgress => {
        if (!user) {
            return createDefaultModuleProgress();
        }

        return user.modules[moduleId] ?? createDefaultModuleProgress();
    }, [user]);

    const startSession = useCallback((moduleId: number) => {
        setCurrentSession({
            moduleId,
            startedAt: new Date().toISOString(),
            sectionsViewed: [],
        });
    }, []);

    const endSession = useCallback(() => {
        if (!currentSession || !user) {
            return;
        }

        const sessionRecord: SessionRecord = {
            startedAt: currentSession.startedAt,
            endedAt: new Date().toISOString(),
            moduleId: currentSession.moduleId,
            sectionsViewed: currentSession.sectionsViewed,
        };

        updateUserState((prevUser) => ({
            ...prevUser,
            sessionHistory: [...(prevUser.sessionHistory || []), sessionRecord],
        }));

        setCurrentSession(null);
    }, [currentSession, updateUserState, user]);

    const logout = useCallback(async () => {
        if (currentSession) {
            endSession();
        }

        try {
            await writesRef.current;
            await dal.auth.logout();
        } catch (error) {
            console.warn('Logout failed.', error);
        } finally {
            setCurrentSession(null);
            identityRef.current = { epoch: identityRef.current.epoch + 1, userId: null, preview: false };
            publishUser(null);
        }
    }, [currentSession, endSession, publishUser]);

    const updateProgress = useCallback((sectionOrInteractiveId: string, type: 'section' | 'interactive') => {
        updateModuleProgress(currentModuleId, sectionOrInteractiveId, type);
    }, [currentModuleId, updateModuleProgress]);

    const userWithLegacyProgress = useMemo(() => {
        if (!user) {
            return null;
        }

        return {
            ...user,
            points: user.totalPoints,
            progress: user.modules[currentModuleId] ?? createDefaultModuleProgress(),
        };
    }, [currentModuleId, user]);

    const value: AuthContextType = {
        user: userWithLegacyProgress,
        loading,
        progressLoadError,
        retryProgressLoad,
        isAuthenticated: !!userWithLegacyProgress,
        login,
        signup,
        logout,
        updateModuleProgress,
        completeGuidedSection,
        completeGuidedInteraction,
        addPoints,
        updateLastViewedSection,
        resetModuleProgress,
        resetProgress: () => resetModuleProgress(currentModuleId),
        setModuleCertificate,
        setFinalCertification,
        getModuleProgress,
        startSession,
        endSession,
        updateProgress,
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};
