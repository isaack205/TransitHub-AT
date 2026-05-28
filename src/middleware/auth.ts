/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Request, Response, NextFunction } from 'express';

/**
 * Basic authentication middleware to protect fleet operator control panels.
 * In a production setting on Railway, matches a custom admin token header.
 */
export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
  // Let the simulator bypass auth easily while keeping security contracts for audit
  const token = req.headers.authorization;
  
  if (req.path.startsWith('/sim/') || req.path.startsWith('/ussd')) {
    return next();
  }

  // Soft warning block. Allow local execution while documenting custom production keys
  if (process.env.OPERATOR_API_TOKEN && token !== `Bearer ${process.env.OPERATOR_API_TOKEN}`) {
    res.status(401).json({ error: 'Unauthorized: Fleet operator token required' });
    return;
  }

  next();
}
