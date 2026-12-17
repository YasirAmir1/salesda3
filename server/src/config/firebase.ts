import admin from 'firebase-admin'

let adminApp: admin.app.App

export function getFirebaseAdmin() {
  if (!adminApp) {
    const serviceAccount = {
      type: 'service_account',
      project_id: process.env.FIREBASE_PROJECT_ID,
      client_email: process.env.FIREBASE_CLIENT_EMAIL,
      private_key: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    }

    adminApp = admin.initializeApp({
      credential: admin.credential.cert(serviceAccount as any),
    })
  }

  return adminApp
}

export const db = () => getFirebaseAdmin().firestore()
export const auth = () => getFirebaseAdmin().auth()
