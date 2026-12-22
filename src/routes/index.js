import { Router } from 'express';
import { crudRouter } from '../lib/crud.js';
import { requireAuth } from '../middleware/auth.js';
import { buyResource } from '../resources/buylist.js';
import { budgetResource, expensesRouter } from '../resources/expenses.js';
import { foodResource } from '../resources/food.js';
import { goalsRouter } from '../resources/goals.js';
import { habitsRouter } from '../resources/habits.js';
import { journalResource } from '../resources/journal.js';
import { sleepResource } from '../resources/sleep.js';
import { taskResource } from '../resources/tasks.js';
import { termResource } from '../resources/terms.js';
import { watchResource } from '../resources/watchlist.js';
import { sendOk } from '../utils/response.js';
import { areasRouter } from './areas.routes.js';
import { authRouter } from './auth.routes.js';
import { itemsRouter } from './items.routes.js';
import { overviewRouter, settingsRouter } from './misc.routes.js';
import { calendarRouter } from './calendar.js';
import { routineRouter } from './routines.js';
import { focusRouter } from './focus.js';
import { remindersRouter } from './reminders.js';
import { pushRouter, scheduledDispatch } from './push.js';
import { countdownResource } from '../resources/countdowns.js';
import { decisionResource } from '../resources/decisions.js';
import { targetResource } from '../resources/health.js';
import { waterResource } from '../resources/water.js';
import { weightResource } from '../resources/weight.js';
import { workoutResource, planResource } from '../resources/workouts.js';
import { workoutStatsRouter } from './workoutStats.js';
import { moodResource } from '../resources/mood.js';
import { medicinesRouter } from './medicines.js';
import { screenResource } from '../resources/screen.js';
import { healthRouter } from './health.js';
import { IncomeResource } from '../resources/income.js';
import { financeRouter } from './finance.js';
import { SubscriptionResource } from '../resources/subscriptions.js';
import { LoanResource } from '../resources/loans.js';
import { SavingsGoalResource } from '../resources/savings.js';
import { WealthSnapshotResource } from '../resources/wealth.js';
import { BillResource } from '../resources/bills.js';
import { BookResource } from '../resources/books.js';
import { CourseResource } from '../resources/learning.js';
import { vaultRouter } from './vault.routes.js';

/** Everything under /api. Only /health and /auth/login are public. */
export function apiRouter(limiters) {
  const router = Router();

  router.get('/health', (_req, res) => sendOk(res, { status: 'ok' }));
  router.use('/auth', authRouter(limiters));

  // requireAuth also enforces the CSRF token on writes.
  router.use('/areas', requireAuth, areasRouter());
  router.use('/goals', requireAuth, goalsRouter());
  router.use('/tasks', requireAuth, crudRouter(taskResource));
  router.use('/habits', requireAuth, habitsRouter());
  router.use('/journal', requireAuth, crudRouter(journalResource));
  router.use('/buylist', requireAuth, crudRouter(buyResource));
  router.use('/terms', requireAuth, crudRouter(termResource));
  router.use('/sleep', requireAuth, crudRouter(sleepResource));
  router.use('/watchlist', requireAuth, crudRouter(watchResource));
  router.use('/expenses', requireAuth, expensesRouter());
  router.use('/budgets', requireAuth, crudRouter(budgetResource));
  router.use('/food', requireAuth, crudRouter(foodResource));
  router.use('/calendar', requireAuth, calendarRouter());
  router.use('/routines', requireAuth, routineRouter());
  router.use('/focus', requireAuth, focusRouter());
  router.use('/reminders', requireAuth, remindersRouter());
  router.post('/push/dispatch', scheduledDispatch);
  router.use('/push', requireAuth, pushRouter());
  router.use('/countdowns', requireAuth, crudRouter(countdownResource));
  router.use('/decisions', requireAuth, crudRouter(decisionResource));
  router.use('/targets', requireAuth, crudRouter(targetResource));
  router.use('/water', requireAuth, crudRouter(waterResource));
  router.use('/weight', requireAuth, crudRouter(weightResource));
  router.use('/workout-plans', requireAuth, crudRouter(planResource));
  router.use('/workouts', requireAuth, crudRouter(workoutResource));
  router.use('/workout-stats', requireAuth, workoutStatsRouter());
  router.use('/mood', requireAuth, crudRouter(moodResource));
  router.use('/medicines', requireAuth, medicinesRouter());
  router.use('/screen', requireAuth, crudRouter(screenResource));
  router.use('/health-overview', requireAuth, healthRouter());
  router.use('/income', requireAuth, crudRouter(IncomeResource));
  router.use('/finance', requireAuth, financeRouter());
  router.use('/subscriptions', requireAuth, crudRouter(SubscriptionResource));
  router.use('/loans', requireAuth, crudRouter(LoanResource));
  router.use('/savings', requireAuth, crudRouter(SavingsGoalResource));
  router.use('/wealth', requireAuth, crudRouter(WealthSnapshotResource));
  router.use('/bills', requireAuth, crudRouter(BillResource));
  router.use('/books', requireAuth, crudRouter(BookResource));
  router.use('/learning', requireAuth, crudRouter(CourseResource));
  router.use('/vault', requireAuth, vaultRouter(limiters));
  router.use('/items', requireAuth, itemsRouter());
  router.use('/settings', requireAuth, settingsRouter(limiters));
  router.use('/', overviewRouter()); // /dashboard, /today, /search

  return router;
}
