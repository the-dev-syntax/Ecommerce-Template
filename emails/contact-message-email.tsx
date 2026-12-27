import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Tailwind,
  Text,
} from '@react-email/components'

export type ContactMessageEmailProps = {
  siteName: string
  name: string
  email: string
  subject: string
  message: string
}

export default function ContactMessageEmail({
  siteName,
  name,
  email,
  subject,
  message,
}: ContactMessageEmailProps) {
  return (
    <Html>
      <Preview>{subject}</Preview>
      <Tailwind>
        <Head />
        <Body className='bg-white font-sans'>
          <Container className='max-w-xl'>
            <Heading>New contact message</Heading>
            <Text className='text-gray-600'>
              Sent from the {siteName} contact form.
            </Text>
            <Section className='my-4 rounded-lg border border-solid border-gray-300 p-4'>
              <Text className='mb-0 text-gray-500'>From</Text>
              <Text className='mt-0'>
                {name} &lt;{email}&gt;
              </Text>
              <Text className='mb-0 mt-4 text-gray-500'>Subject</Text>
              <Text className='mt-0'>{subject}</Text>
              <Text className='mb-0 mt-4 text-gray-500'>Message</Text>
              <Text className='mt-0 whitespace-pre-wrap'>{message}</Text>
            </Section>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  )
}
