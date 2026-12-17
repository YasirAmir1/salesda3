import { Router, Request, Response } from 'express'
import { authenticate } from '../middleware/auth'

const router = Router()

router.get('/', authenticate, async (_req: Request, res: Response) => {
  return res.json({ invoices: [], message: 'Invoices placeholder' })
})

export const invoiceRoutes = router