import { supabase } from '../lib/supabase';
import type { User, ModuleProgress, SessionRecord } from '../types';

// ============================================================
// HELPERS
// ============================================================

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

function rowToModuleProgress(row: Record<string, unknown> | null): ModuleProgress {
    if (!row) return createDefaultModuleProgress();
    return {
        completedSections: (row.completed_sections as string[]) ?? [],
        completedInteractives: (row.completed_interactives as string[]) ?? [],
        guidedCompletedSections: Array.isArray(row.guided_completed_sections) ? row.guided_completed_sections.filter((id): id is string => typeof id === 'string') : [],
        guidedCompletedInteractives: Array.isArray(row.guided_completed_interactives) ? row.guided_completed_interactives.filter((id): id is string => typeof id === 'string') : [],
        points: (row.points as number) ?? 0,
        startedAt: (row.started_at as string) ?? null,
        completedAt: (row.completed_at as string) ?? null,
        lastViewedSection: (row.last_viewed_section as string) ?? 'overview',
        certificateId: (row.certificate_id as string) ?? null,
        certificateHash: (row.certificate_hash as string) ?? null,
    };
}

// ============================================================
// LOAD FULL USER FROM DATABASE
// ============================================================

async function loadFullUser(supabaseUser: { id: string; email?: string }): Promise<User | null> {
    const [profileResult, progressResult, sessionsResult] = await Promise.all([
        supabase.from('user_profiles').select('*').eq('id', supabaseUser.id).single(),
        supabase.from('module_progress').select('*').eq('user_id', supabaseUser.id),
        supabase
            .from('session_history')
            .select('*')
            .eq('user_id', supabaseUser.id)
            .order('created_at', { ascending: false })
            .limit(50),
    ]);

    if (progressResult.error) throw new Error('Saved course progress could not be loaded. Retry before making changes.');
    if (profileResult.error && profileResult.error.code !== 'PGRST116') {
        throw new Error('Your course profile could not be loaded. Retry before making changes.');
    }

    const profile = profileResult.data;
    const progressRows = progressResult.data ?? [];
    const sessionRows = sessionsResult.data ?? [];

    // If no profile yet, create one (first login/signup)
    if (!profile) {
        const email = supabaseUser.email ?? '';
        const newProfile = {
            id: supabaseUser.id,
            email,
            name: email.split('@')[0] ?? 'Vanguard Pioneer',
            picture: `https://api.dicebear.com/7.x/initials/svg?seed=${email}`,
            total_points: 0,
            final_certification_id: null,
            final_certification_hash: null,
        };

        const { error } = await supabase.from('user_profiles').insert(newProfile);
        if (error) {
            console.error('Error creating user profile:', error);
            throw new Error('Your course profile could not be initialized. Retry before making changes.');
        }

        return {
            email: newProfile.email,
            name: newProfile.name,
            picture: newProfile.picture,
            createdAt: new Date().toISOString(),
            totalPoints: 0,
            modules: {
                1: createDefaultModuleProgress(),
                2: createDefaultModuleProgress(),
                3: createDefaultModuleProgress(),
                4: createDefaultModuleProgress(),
            },
            sessionHistory: [],
            finalCertificationId: null,
            finalCertificationHash: null,
        };
    }

    const modules: User['modules'] = {
        1: createDefaultModuleProgress(),
        2: createDefaultModuleProgress(),
        3: createDefaultModuleProgress(),
        4: createDefaultModuleProgress(),
    };

    for (const row of progressRows) {
        const moduleId = row.module_id as 1 | 2 | 3 | 4;
        if (moduleId >= 1 && moduleId <= 4) {
            modules[moduleId] = rowToModuleProgress(row);
        }
    }

    const sessionHistory: SessionRecord[] = sessionRows.map((row) => ({
        startedAt: row.started_at as string,
        endedAt: row.ended_at as string,
        moduleId: row.module_id as number,
        sectionsViewed: (row.sections_viewed as string[]) ?? [],
    }));

    return {
        email: profile.email as string,
        name: profile.name as string,
        picture: profile.picture as string,
        createdAt: profile.created_at as string,
        totalPoints: profile.total_points as number,
        modules,
        sessionHistory,
        finalCertificationId: profile.final_certification_id as string | null,
        finalCertificationHash: profile.final_certification_hash as string | null,
    };
}

// ============================================================
// MODULE-LEVEL CACHE FOR CURRENT USER ID
// ============================================================

let _currentUserId: string | null = null;
let _authRevision = 0;
const initialAuthRevision = _authRevision;

// Initialize from current session
void supabase.auth.getSession().then(({ data: { session } }) => {
    if (_authRevision === initialAuthRevision) _currentUserId = session?.user?.id ?? null;
});

// Listen for auth changes
supabase.auth.onAuthStateChange((_, session) => {
    _authRevision++;
    _currentUserId = session?.user?.id ?? null;
});

// ============================================================
// DATA ACCESS LAYER
// ============================================================

export const dal = {
    auth: {
        /**
         * Listen for auth state changes and load full user data.
         * Fires immediately with INITIAL_SESSION, then on every login/logout.
         * @returns unsubscribe function
         */
        onAuthStateChanged(callback: (user: User | null, userId?: string | null, loadError?: Error | null) => void): () => void {
            let initialResolved = false;
            let requestRevision = 0;
            let active = true;
            let deferredLoad: ReturnType<typeof setTimeout> | null = null;

            // Safety valve: if Supabase doesn't respond within 6 s (e.g. project still waking up),
            // treat as unauthenticated so the login page renders immediately instead of hanging.
            const safetyTimeout = setTimeout(() => {
                if (!initialResolved) {
                    initialResolved = true;
                    callback(null);
                }
            }, 6000);

            const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
                const revision = ++requestRevision;
                if (deferredLoad !== null) clearTimeout(deferredLoad);
                // First event proves Supabase is responsive — clear the safety timeout
                if (!initialResolved) {
                    initialResolved = true;
                    clearTimeout(safetyTimeout);
                }

                if (session?.user) {
                    const sessionUser = { id: session.user.id, email: session.user.email };
                    // The SDK holds its auth lock while notifying subscribers; REST must start afterward.
                    deferredLoad = setTimeout(async () => {
                        deferredLoad = null;
                        if (!active || revision !== requestRevision || _currentUserId !== sessionUser.id) return;
                        try {
                            const user = await loadFullUser(sessionUser);
                            if (active && revision === requestRevision && _currentUserId === sessionUser.id) callback(user, sessionUser.id, null);
                        } catch (cause) {
                            if (active && revision === requestRevision && _currentUserId === sessionUser.id) {
                                callback(null, sessionUser.id, cause instanceof Error ? cause : new Error('Saved course progress could not be loaded.'));
                            }
                        }
                    }, 0);
                } else {
                    if (active) callback(null, null);
                }
            });

            return () => {
                active = false;
                requestRevision++;
                clearTimeout(safetyTimeout);
                if (deferredLoad !== null) clearTimeout(deferredLoad);
                subscription?.unsubscribe();
            };
        },

        /**
         * Sign in with email and password
         */
        async login(email: string, password: string): Promise<void> {
            const { error } = await supabase.auth.signInWithPassword({ email, password });
            if (error) throw new Error(error.message);
        },

        /**
         * Sign up with email and password.
         * Returns whether email confirmation is required before the user can sign in.
         */
        async signup(email: string, password: string): Promise<{ requiresConfirmation: boolean }> {
            const { data, error } = await supabase.auth.signUp({ email, password });
            if (error) throw new Error(error.message);
            // If Supabase returned a session immediately, confirmation is disabled
            return { requiresConfirmation: !data.session };
        },

        /**
         * Send a password reset email
         */
        async resetPassword(email: string): Promise<void> {
            const { error } = await supabase.auth.resetPasswordForEmail(email, {
                redirectTo: `${window.location.origin}/reset-password`,
            });
            if (error) throw new Error(error.message);
        },

        /**
         * Set a new password (called after user lands on /reset-password with a valid token)
         */
        async updatePassword(newPassword: string): Promise<void> {
            const { error } = await supabase.auth.updateUser({ password: newPassword });
            if (error) throw new Error(error.message);
        },

        /**
         * Sign out
         */
        async logout(): Promise<void> {
            const { error } = await supabase.auth.signOut();
            if (error) throw new Error(error.message);
        },

        /**
         * Get the current authenticated user ID
         */
        getUserId(): string | null {
            return _currentUserId;
        },
        async loadCurrentUser(): Promise<{ user: User | null; userId: string | null }> {
            const { data: { session }, error } = await supabase.auth.getSession();
            if (error) throw new Error('Your course session could not be loaded.');
            const userId = session?.user?.id ?? null;
            if (_currentUserId !== userId) throw new Error('The signed-in account changed while loading progress.');
            const user = session?.user ? await loadFullUser(session.user) : null;
            if (_currentUserId !== userId) throw new Error('The signed-in account changed while loading progress.');
            return { user, userId };
        },
    },

    user: {
        /**
         * Update user profile and module progress
         */
        async completeGuidedProgress(userId: string, moduleId: 1 | 2 | 3 | 4, kind: 'section' | 'interactive' | 'reset', activityId: string): Promise<{ progress: ModuleProgress; totalPoints: number }> {
            if (_currentUserId !== userId) throw new Error('The signed-in account changed before progress could be saved.');
            const { data, error } = await supabase.rpc('complete_guided_module_progress', {
                p_module_id: moduleId, p_kind: kind, p_activity_id: activityId,
            });
            if (error) {
                if (error.code === 'PGRST202' || error.code === '42883') throw new Error('Guided progress cannot be saved until its prepared database update is installed.');
                throw new Error(error.message || 'Guided progress could not be saved.');
            }
            if (_currentUserId !== userId) throw new Error('The signed-in account changed before progress could be saved.');
            const saved = data as { module_progress?: Record<string, unknown>; total_points?: number } | null;
            const row = saved?.module_progress;
            if (!row || row.user_id !== userId || row.module_id !== moduleId || !Array.isArray(row.guided_completed_sections)
                || !Array.isArray(row.guided_completed_interactives) || !Number.isSafeInteger(saved?.total_points) || saved!.total_points! < 0) {
                throw new Error('Arsenal could not verify the saved guided progress response. Retry before continuing.');
            }
            return { progress: rowToModuleProgress(row), totalPoints: saved!.total_points! };
        },
        async updateUser(userId: string, user: User): Promise<void> {
            const assertOwner = () => {
                if (!userId || _currentUserId !== userId) throw new Error('The signed-in account changed before progress could be saved.');
            };
            assertOwner();
            // Update user_profiles
            const { error: profileError } = await supabase.from('user_profiles').upsert({
                id: userId,
                email: user.email,
                name: user.name,
                picture: user.picture,
                total_points: user.totalPoints,
                final_certification_id: user.finalCertificationId,
                final_certification_hash: user.finalCertificationHash,
                updated_at: new Date().toISOString(),
            });

            if (profileError) {
                console.error('Error updating user profile:', profileError);
                throw profileError;
            }
            assertOwner();

            // Upsert module progress for modules that have data
            const progressRows = ([1, 2, 3, 4] as const)
                .map((moduleId) => {
                    const mp = user.modules[moduleId];
                    return {
                        user_id: userId,
                        module_id: moduleId,
                        completed_sections: mp.completedSections,
                        completed_interactives: mp.completedInteractives,
                        points: mp.points,
                        started_at: mp.startedAt,
                        completed_at: mp.completedAt,
                        last_viewed_section: mp.lastViewedSection,
                        certificate_id: mp.certificateId,
                        certificate_hash: mp.certificateHash,
                        updated_at: new Date().toISOString(),
                    };
                })
                .filter(
                    (row) =>
                        row.started_at !== null ||
                        row.completed_sections.length > 0 ||
                        row.completed_interactives.length > 0 ||
                        row.points > 0
                );

            if (progressRows.length > 0) {
                const { error: progressError } = await supabase.from('module_progress').upsert(progressRows, {
                    onConflict: 'user_id,module_id',
                });

                if (progressError) {
                    console.error('Error updating module progress:', progressError);
                    throw progressError;
                }
                assertOwner();
            }
        },

        /**
         * Admin: Load all students' profiles, module progress, and session history.
         * Requires the current user to be authenticated as an admin email (see RLS policies).
         */
        async getAllStudents(): Promise<import('../types').Student[]> {
            const [profilesResult, progressResult, sessionsResult] = await Promise.all([
                supabase.from('user_profiles').select('*').order('created_at', { ascending: false }),
                supabase.from('module_progress').select('*'),
                supabase.from('session_history').select('*').order('created_at', { ascending: false }),
            ]);

            const profiles = profilesResult.data ?? [];
            const allProgress = progressResult.data ?? [];
            const allSessions = sessionsResult.data ?? [];

            const now = Date.now();
            const twoDaysAgo = now - 48 * 60 * 60 * 1000;
            const oneDayAgo = now - 24 * 60 * 60 * 1000;

            return profiles.map((profile) => {
                const userId = profile.id as string;
                const userProgress = allProgress.filter((p) => p.user_id === userId);
                const userSessions = allSessions.filter((s) => s.user_id === userId);

                const moduleProgress: import('../types').Student['moduleProgress'] = {};
                for (const row of userProgress) {
                    const moduleId = row.module_id as number;
                    moduleProgress[moduleId] = rowToModuleProgress(row);
                }
                // Fill in missing modules with defaults
                for (const mId of [1, 2, 3, 4]) {
                    if (!moduleProgress[mId]) moduleProgress[mId] = createDefaultModuleProgress();
                }

                const sessionHistory: import('../types').SessionRecord[] = userSessions.map((row) => ({
                    startedAt: row.started_at as string,
                    endedAt: row.ended_at as string,
                    moduleId: row.module_id as number,
                    sectionsViewed: (row.sections_viewed as string[]) ?? [],
                }));

                // Determine status
                const latestSession = userSessions[0];
                const lastActiveTime = latestSession
                    ? new Date(latestSession.created_at as string).getTime()
                    : new Date(profile.created_at as string).getTime();

                let status: 'active' | 'inactive' | 'at-risk' = 'inactive';
                if (lastActiveTime > oneDayAgo) status = 'active';
                else if (lastActiveTime < twoDaysAgo) status = 'at-risk';

                return {
                    id: userId,
                    email: profile.email as string,
                    name: profile.name as string,
                    avatar: profile.picture as string,
                    enrolledAt: profile.created_at as string,
                    lastActive: latestSession
                        ? (latestSession.created_at as string)
                        : (profile.created_at as string),
                    totalPoints: profile.total_points as number,
                    moduleProgress,
                    assignments: [],
                    status,
                    sessionHistory,
                };
            });
        },
    },
};
