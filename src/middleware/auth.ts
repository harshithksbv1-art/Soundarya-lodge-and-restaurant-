import type { Request, Response, NextFunction } from 'express';
import { verifyAdminSessionToken } from '../server/security.ts';

export interface AuthRequest extends Request {
  adminUser?: {
    id: number;
    uid: string;
    email: string;
    displayName: string;
    role: string;
  };
}

export const requireAuth = (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please enter your 5-digit admin PIN to continue.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const session = verifyAdminSessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Your session expired. Please enter your 5-digit PIN again.' });
    return;
  }

  req.adminUser = {
    id: 1,
    uid: 'owner',
    email: '',
    displayName: session.name,
    role: 'owner',
  };
  next();
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void => {
  if (!req.adminUser) {
    res.status(401).json({ error: 'Please sign in with your 5-digit PIN.' });
    return;
  }
  next();
};
