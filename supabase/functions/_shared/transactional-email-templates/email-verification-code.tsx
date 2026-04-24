/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Text,
} from 'npm:@react-email/components@0.0.22'
import type { TemplateEntry } from './registry.ts'

interface Props {
  code?: string
  siteName?: string
  language?: 'en' | 'ru' | 'es'
}

const COPY = {
  en: {
    preview: 'Your email verification code',
    heading: 'Verify your email',
    intro: 'Use the code below to confirm your email address. It expires in 15 minutes.',
    footer: 'If you did not request this, you can safely ignore this email.',
  },
  ru: {
    preview: 'Ваш код подтверждения email',
    heading: 'Подтвердите ваш email',
    intro: 'Используйте код ниже, чтобы подтвердить адрес электронной почты. Код действителен 15 минут.',
    footer: 'Если вы не запрашивали этот код, просто проигнорируйте письмо.',
  },
  es: {
    preview: 'Tu código de verificación de email',
    heading: 'Verifica tu email',
    intro: 'Usa el código de abajo para confirmar tu dirección de email. Expira en 15 minutos.',
    footer: 'Si no solicitaste esto, puedes ignorar este email.',
  },
}

export const EmailVerificationCode = ({ code = '123456', siteName = 'Planvia', language = 'en' }: Props) => {
  const t = COPY[language] || COPY.en
  return (
    <Html>
      <Head />
      <Preview>{t.preview}</Preview>
      <Body style={body}>
        <Container style={container}>
          <Heading style={h1}>{t.heading}</Heading>
          <Text style={text}>{t.intro}</Text>
          <Section style={codeBox}>
            <Text style={codeText}>{code}</Text>
          </Section>
          <Text style={muted}>{t.footer}</Text>
          <Text style={muted}>— {siteName}</Text>
        </Container>
      </Body>
    </Html>
  )
}

const body: React.CSSProperties = { backgroundColor: '#ffffff', fontFamily: 'Arial, sans-serif', margin: 0, padding: 0 }
const container: React.CSSProperties = { maxWidth: '480px', margin: '0 auto', padding: '40px 24px' }
const h1: React.CSSProperties = { color: '#0f172a', fontSize: '24px', fontWeight: 700, margin: '0 0 16px' }
const text: React.CSSProperties = { color: '#334155', fontSize: '15px', lineHeight: '22px', margin: '0 0 24px' }
const codeBox: React.CSSProperties = { backgroundColor: '#f1f5f9', borderRadius: '12px', padding: '20px', textAlign: 'center', margin: '0 0 24px' }
const codeText: React.CSSProperties = { color: '#0f172a', fontSize: '32px', fontWeight: 700, letterSpacing: '8px', margin: 0, fontFamily: 'monospace' }
const muted: React.CSSProperties = { color: '#94a3b8', fontSize: '13px', lineHeight: '20px', margin: '0 0 8px' }

export const template = {
  component: EmailVerificationCode,
  subject: (data: Props) => {
    const lang = data?.language || 'en'
    if (lang === 'ru') return 'Код подтверждения email'
    if (lang === 'es') return 'Código de verificación de email'
    return 'Your email verification code'
  },
  displayName: 'Email verification code',
  previewData: { code: '123456', siteName: 'Planvia', language: 'en' },
} satisfies TemplateEntry
