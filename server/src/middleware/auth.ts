import { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'

export interface AuthRequest extends Request {
  user?: {
    id: string
    role: string
    governorate?: string
    supervisor?: string
  }
}

export const authenticate = (req: AuthRequest, res: Response, next: NextFunction) => {
  const token = req.headers.authorization?.split(' ')[1]

  if (!token) {
    return res.status(401).json({ error: 'Unauthorized - No token provided' })
  }

  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || 'kallah-secret-change-in-production'
    ) as any
    req.user = {
      id: decoded.id,
      role: decoded.role,
      governorate: decoded.governorate,
      supervisor: decoded.supervisor,
    }
    next()
  } catch {
    return res.status(401).json({ error: 'Unauthorized - Invalid token' })
  }
}

export const requireRole = (...roles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden - Insufficient permissions' })
    }

    next()
  }
}

export const requireGovernorate = (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  if (req.user.role === 'admin') {
    return next()
  }

  if (!req.user.governorate) {
    return res.status(403).json({ error: 'Forbidden - No governorate assigned' })
  }

  next()
}

export const canAccessGovernorate = (req: AuthRequest, res: Response, next: NextFunction) => {
  const { governorate } = req.params
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  if (req.user.role === 'admin') {
    return next()
  }

  if (req.user.governorate !== governorate) {
    return res.status(403).json({ error: 'Forbidden - Access denied for this governorate' })
  }

  next()
}