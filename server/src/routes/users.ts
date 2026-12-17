import { Router, Request, Response } from 'express'
import { authenticate, requireRole } from '../middleware/auth'

const router = Router()

router.get('/', authenticate, requireRole('admin', 'sales_manager'), async (_req: Request, res: Response) => {
  return res.json({ users: [], message: 'Users placeholder' })
})

export const userRoutes = router