// Index file to re-export all curricula
import { pioneerCurriculum } from './pioneer/curriculumData';
import { homeschoolCurriculum } from './homeschool/curriculumData';
import { t3Curriculum } from './t3/curriculumData';
import { web3Curriculum } from './web3/curriculumData';
import { arenaCurriculum } from './arena/curriculumData';
import type { ProgramCurriculum } from '../types';

const optionalCurricula = import.meta.glob<ProgramCurriculum>('./hermes/curriculumData.ts', { eager: true, import: 'hermesCurriculum' });
const hermesCurriculum = optionalCurricula['./hermes/curriculumData.ts'];

export const curriculumRegistry: Record<string, ProgramCurriculum> = {
    pioneer: pioneerCurriculum,
    homeschool: homeschoolCurriculum,
    t3: t3Curriculum,
    web3: web3Curriculum,
    arena: arenaCurriculum,
    ...(hermesCurriculum ? { hermes: hermesCurriculum } : {}),
};

export const getCurriculumByProgramId = (programId: string): ProgramCurriculum | undefined => {
    return curriculumRegistry[programId];
};

export {
    pioneerCurriculum,
    homeschoolCurriculum,
    t3Curriculum,
    web3Curriculum,
    arenaCurriculum,
    hermesCurriculum,
};
