import { Router, Request, Response } from 'express'
import { authenticate } from '../middleware/auth'
import { generateToken } from '../config/firebase'

const router = Router()

router.post('/login', async (req: Request, res: Response) => {
  try {
    const { username, password } = req.body
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' })
    }

    return res.json({ error: 'Auth implementation pending Firebase setup' })
  } catch (error: any) {
    return res.status(500).json({ error: error.message })
  }
})

router.get('/me', authenticate, async (_req: Request, res: Response) => {
  return res.json({ message: 'Auth placeholder' })
})

export const authRoutes = router