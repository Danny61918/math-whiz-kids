import { useEffect, useRef, useState } from 'react';
import { getSkill } from '../data/skills';
import { audioService } from '../services/audioService';
import { useGameStore, type SessionSummary } from '../store/useGameStore';
import { questionCoins, sessionBonus } from './rewards';

/** Score, coins and moving on for practices whose questions have their own screens. */
export function useShortSession(skillId: string, total: number) {
    const addCoins = useGameStore((s) => s.addCoins);
    const recordAnswer = useGameStore((s) => s.recordAnswer);
    const completeSession = useGameStore((s) => s.completeSession);
    const [index, setIndex] = useState(0);
    const [correct, setCorrect] = useState(0);
    const [earned, setEarned] = useState(0);
    const [award, setAward] = useState<{ coins: number; summary: SessionSummary | null } | null>(null);
    const [finished, setFinished] = useState(false);
    const startRef = useRef(0);

    useEffect(() => {
        startRef.current = Date.now();
    }, [index]);

    const elapsed = () => Date.now() - startRef.current;

    /** Records the question. On the last one everything is awarded at once, so leaving early loses nothing. */
    const score = (good: boolean) => {
        const skill = getSkill(skillId);
        const nextCorrect = correct + (good ? 1 : 0);
        const nextEarned = earned + (skill ? questionCoins(skill, !good) : 0);
        recordAnswer(skillId, good, elapsed());
        setCorrect(nextCorrect);
        setEarned(nextEarned);
        if (index + 1 < total) return;
        const coins = sessionBonus(nextEarned, nextCorrect, total);
        addCoins(coins);
        setAward({ coins, summary: completeSession({ skillId, correct: nextCorrect, total }) });
    };

    /** Opens the next question; false when the session is over. */
    const advance = (): boolean => {
        if (index + 1 < total) {
            setIndex(index + 1);
            return true;
        }
        audioService.playWin();
        setFinished(true);
        return false;
    };

    return { index, correct, award, finished, score, advance, elapsed };
}
