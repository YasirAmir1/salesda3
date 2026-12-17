import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'

dotenv.config()

import { userRoutes } from './routes/users'
import { authRoutes } from './routes/auth'
import { productRoutes } from './routes/products'
import { invoiceRoutes } from './routes/invoices'
import { customerRoutes } from './routes/customers'

const app = express()
const PORT = process.env.PORT || 5000

app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:5173' }))
app.use(express.json())

app.use('/api/auth', authRoutes)
app.use('/api/users', userRoutes)
app.use('/api/products', productRoutes)
app.use('/api/invoices', invoiceRoutes)
app.use('/api/customers', customerRoutes)

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'kallah-server' })
})

app.listen(PORT, () => {
  console.log(`Kallah-Iraq server running on port ${PORT}`)
})

export default app