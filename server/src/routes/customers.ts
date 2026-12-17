import { Router, Request, Response } from 'express'
import { authenticate } from '../middleware/auth'

const router = Router()

router.get('/', authenticate, async (_req: Request, res: Response) => {
  return res.json({ customers: [], message: 'Customers placeholder' })
})

export const customerRoutes = router