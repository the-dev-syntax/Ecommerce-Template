import {
    Body,
    Column,
    Container,
    Head,
    Heading,
    Html,
    Img,
    Link,
    Preview,
    Row,
    Section,
    Tailwind,
    Text,
  } from '@react-email/components'
  
import { formatCurrency, round2 } from '@/lib/utils'
import { OrderWithUser } from '@/lib/db/models/order.model'
import { getSetting } from '@/lib/actions/setting.actions'
import { getSiteUrl } from '@/lib/env'
import type { EmailTemplateContent } from '@/lib/email-templates'

  
  type OrderInformationProps = {
    order: OrderWithUser
    content?: EmailTemplateContent
  }
  
  PurchaseReceiptEmail.PreviewProps = {
    order: {
      _id: '123',
      isPaid: true,
      paidAt: new Date(),
      totalPrice: 100,
      itemsPrice: 100,
      taxPrice: 0,
      shippingPrice: 0,
      user: {
        name: 'John Doe',
        email: 'john.doe@example.com',
      },
      shippingAddress: {
        fullName: 'John Doe',
        street: '123 Main St',
        city: 'New York',
        postalCode: '12345',
        country: 'USA',
        phone: '123-456-7890',
        province: 'New York',
      },
      items: [
        {
          clientId: '123',
          name: 'Product 1',
          image: 'https://placehold.co/400',
          price: 100,
          quantity: 1,
          product: '123',
          slug: 'product-1',
          category: 'Category 1',
          countInStock: 10,
        },
      ],
      paymentMethod: 'PayPal',
      currency: 'USD',
      expectedDeliveryDate: new Date(),
      isDelivered: true,
    } as OrderWithUser,
  } satisfies OrderInformationProps

  const dateFormatter = new Intl.DateTimeFormat('en', { dateStyle: 'medium' })
  
  export default async function PurchaseReceiptEmail({ order, content }: OrderInformationProps) {

    const { site, brand, seller } = await getSetting()
    const baseUrl = getSiteUrl()
    const logoSrc = new URL(brand.emailLogo || site.logo, baseUrl).toString()
    const taxIncluded = order.taxInclusive !== false
    // Order items are stored gross (VAT-inclusive). The receipt shows the net
    // subtotal, then VAT, then shipping, so the lines reconcile to the total.
    const netItemsPrice = taxIncluded
      ? Math.max(0, round2(order.itemsPrice - order.taxPrice))
      : order.itemsPrice

    return (
      <Html>
        <Preview>{content?.subject || 'View order receipt'}</Preview>
        <Tailwind>
          <Head />
          <Body className='font-sans bg-white'>
            <Container className='max-w-xl'>
              <Img
                src={logoSrc}
                alt={seller.legalNameEn}
                width='140'
                height='40'
                className='mx-auto mb-4'
              />
              <Heading>{content?.heading || 'Purchase Receipt'}</Heading>
              <Text>{seller.legalNameEn}</Text>
              {content?.intro && (
                <Text className='text-gray-600'>{content.intro}</Text>
              )}
              <Section>
                <Row>
                  <Column>
                    <Text className='mb-0 text-gray-500 whitespace-nowrap text-nowrap mr-4'>
                      Order ID
                    </Text>
                    <Text className='mt-0 mr-4'>{order._id.toString()}</Text>
                  </Column>
                  <Column>
                    <Text className='mb-0 text-gray-500 whitespace-nowrap text-nowrap mr-4'>
                      Purchased On
                    </Text>
                    <Text className='mt-0 mr-4'>
                      {dateFormatter.format(order.createdAt)}
                    </Text>
                  </Column>
                  <Column>
                    <Text className='mb-0 text-gray-500 whitespace-nowrap text-nowrap mr-4'>
                      Price Paid
                    </Text>
                    <Text className='mt-0 mr-4'>
                      {formatCurrency(order.totalPrice, order.currency)}
                    </Text>
                  </Column>
                </Row>
              </Section>
              <Section className='border border-solid border-gray-500 rounded-lg p-4 md:p-6 my-4'>
                {order.items.map((item) => (
                  <Row key={item.clientId} className='mt-8'>
                    <Column className='w-20'>
                     <Link href={`${baseUrl}/product/${item.slug}`}>
                      <Img
                        width='80'
                        alt={item.name}
                        className='rounded'
                        src={
                          item.image.startsWith('/')
                            ? `${baseUrl}${item.image}`
                            : item.image
                        }
                      />
                      </Link>
                    </Column>
                    <Column className='align-top'>
                      <Link href={`${baseUrl}/product/${item.slug}`}>
                      <Text className='mx-2 my-0'>
                        {item.name}
                        {item.variantLabel ? ` (${item.variantLabel})` : ''} x{' '}
                        {item.quantity}
                      </Text>
                      </Link>
                    </Column>
                    <Column align='right' className='align-top'>
                      <Text className='m-0 '>
                        {formatCurrency(item.price, order.currency)}
                      </Text>
                    </Column>
                  </Row>
                ))}
                {[
                  {
                    name: taxIncluded ? 'Subtotal (excl. VAT)' : 'Items',
                    price: netItemsPrice,
                  },
                  {
                    name: taxIncluded ? 'VAT (included)' : 'VAT',
                    price: order.taxPrice,
                  },
                  { name: 'Shipping', price: order.shippingPrice },
                  { name: 'Total', price: order.totalPrice },
                ].map(({ name, price }) => (
                  <Row key={name} className='py-1'>
                    <Column align='right'>{name}:</Column>
                    <Column align='right' width={70} className='align-top'>
                      <Text className='m-0'>
                        {formatCurrency(price, order.currency)}
                      </Text>
                    </Column>
                  </Row>
                ))}
              </Section>
              <Section className='text-center my-4'>
                <Link
                  href={`${baseUrl}/invoice/${order._id}`}
                  className='text-blue-600 underline'
                >
                  View your tax invoice
                </Link>
              </Section>
              {content?.footer && (
                <Text className='text-center text-sm text-gray-500'>
                  {content.footer}
                </Text>
              )}
            </Container>
          </Body>
        </Tailwind>
      </Html>
    )
  }