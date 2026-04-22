import { Router, type IRouter } from 'express';
import { getGameState, getChampSelectContext } from './lcu.service.js';

export const lcuRouter: IRouter = Router();

lcuRouter.get('/state', async (_req, res) => {
  const state = await getGameState();
  res.json(state);
});

lcuRouter.get('/champ-select/:puuid', async (req, res) => {
  const { puuid } = req.params;
  const context = await getChampSelectContext(puuid);
  if (!context) {
    res.status(404).json({ error: 'Not in champ select or client not connected' });
    return;
  }
  res.json(context);
});
