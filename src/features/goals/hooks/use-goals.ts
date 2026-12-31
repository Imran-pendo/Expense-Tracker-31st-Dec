import { useCallback, useEffect, useState } from "react";
import {
  addContribution,
  createGoal,
  deleteGoal,
  getGoalsByWorkspaceId,
  updateGoal,
} from "@/lib/db/repositories/goals.repo";
import { useDataChanged } from "@/shared/lib/data-events";
import { trackEvent } from "@/lib/analytics";
import { hasJustReachedGoal, projectGoal } from "../lib/goal-projection";
import type { Goal, GoalContribution } from "@/types";

// Module-level so "Goal reached" fires once per goal for the browser session,
// even if the Goals page unmounts and remounts.
const reachedGoalIds = new Set<string>();

export interface UseGoalsReturn {
  goals: Goal[];
  isLoading: boolean;
  addGoal: (goal: Omit<Goal, "id" | "contributions" | "createdAt" | "updatedAt">) => Promise<void>;
  editGoal: (goal: Goal) => Promise<void>;
  removeGoal: (id: string) => Promise<void>;
  contribute: (goalId: string, contribution: Omit<GoalContribution, "id">) => Promise<void>;
  reload: () => Promise<void>;
}

export function useGoals(workspaceId: string): UseGoalsReturn {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const reload = useCallback(async () => {
    setIsLoading(true);
    try {
      setGoals(await getGoalsByWorkspaceId(workspaceId));
    } finally {
      setIsLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- pre-existing data-loading pattern; left unchanged
    reload();
  }, [reload]);

  useDataChanged(reload);

  const addGoal = useCallback(
    async (goal: Omit<Goal, "id" | "contributions" | "createdAt" | "updatedAt">) => {
      const now = new Date().toISOString();
      await createGoal({
        ...goal,
        id: crypto.randomUUID(),
        contributions: [],
        createdAt: now,
        updatedAt: now,
      });
      // A new savings goal is stored.
      trackEvent("Goal created", {
        target_amount: goal.targetAmount,
        has_deadline: !!goal.deadline,
      });
      await reload();
    },
    [reload]
  );

  const editGoal = useCallback(
    async (goal: Goal) => {
      await updateGoal(goal);
      // Changes to a goal are saved.
      trackEvent("Goal updated", {
        target_amount: goal.targetAmount,
        has_deadline: !!goal.deadline,
        contribution_count: goal.contributions.length,
      });
      await reload();
    },
    [reload]
  );

  const removeGoal = useCallback(
    async (id: string) => {
      const removed = goals.find((g) => g.id === id);
      await deleteGoal(id);
      // A goal and its contribution history are removed.
      trackEvent("Goal deleted", {
        target_amount: removed?.targetAmount ?? 0,
        contribution_count: removed?.contributions.length ?? 0,
        was_complete: removed ? projectGoal(removed).isComplete : false,
      });
      await reload();
    },
    [reload, goals]
  );

  const contribute = useCallback(
    async (goalId: string, contribution: Omit<GoalContribution, "id">) => {
      const previous = goals.find((g) => g.id === goalId);
      const updated = await addContribution(goalId, { ...contribution, id: crypto.randomUUID() });
      const projection = projectGoal(updated);
      // Money is logged toward a goal.
      trackEvent("Contribution added", {
        amount: contribution.amount,
        has_note: !!contribution.note,
        progress_percent: Math.min(Math.round(projection.ratio * 100), 100),
      });
      // Contributions now meet the target, so the card shows Goal reached.
      if (hasJustReachedGoal(previous, updated) && !reachedGoalIds.has(updated.id)) {
        reachedGoalIds.add(updated.id);
        trackEvent("Goal reached", {
          target_amount: updated.targetAmount,
          contribution_count: updated.contributions.length,
          has_deadline: !!updated.deadline,
        });
      }
      await reload();
    },
    [reload, goals]
  );

  return { goals, isLoading, addGoal, editGoal, removeGoal, contribute, reload };
}
