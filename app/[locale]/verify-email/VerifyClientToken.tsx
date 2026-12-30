'use client';

import { useState, useTransition } from 'react';
import { sendVerifyEmailAgain, verifyEmailOtp } from '@/lib/actions/user.actions';
import { Link } from '@/i18n/routing';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input'; // Assuming you have Shadcn UI Input
import { useToast } from '@/hooks/use-toast';
import { useSession } from 'next-auth/react';
import { useRouter } from '@/i18n/routing';
import { useTranslations } from 'next-intl';



export default function VerifyClientOtp() {
  const { toast } = useToast();
  const { update , data } = useSession();
  const router = useRouter()
  const t = useTranslations();

  const [otp, setOtp] = useState('');
  const [message, setMessage] = useState(() => t('Enter the 6-digit code sent to your email'));
  const [isSuccess, setIsSuccess] = useState(false);
  const [isValidationEnded, setIsValidationEnded] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleVerifyOtp = async () => {
    if (!otp || otp.length !== 6) {
      toast({
        variant: 'destructive',
        description: t('Please enter a valid 6-digit OTP'),
      });
      return;
    }

    startTransition(async () => {
      const result = await verifyEmailOtp(otp);
      if (result.success) {
        setMessage(t('Email verified successfully, you can now proceed'));
        setIsSuccess(true);
        setIsValidationEnded(true);
        // Update session to reflect verified status, then refresh to update server components
        await update({ id: data?.user?.id });
        // Use router.refresh() to re-fetch server components with updated session
        router.refresh();
        // Small delay to ensure session is updated before navigation
        setTimeout(() => {
          router.push('/');
        }, 100);
      } else {
        setIsValidationEnded(true);
        const errorMessage = t('Invalid or expired verification code, please try again');
        toast({
          variant: 'destructive',
          description: errorMessage,
        });
        setMessage(errorMessage);
      }
    });
  };

  const handleVerifyEmailAgain = async () => {
    startTransition(async () => {      
      const result = await sendVerifyEmailAgain();      
      if (result.success) {
        setMessage(t('Verification email sent successfully, please check your inbox'));
      } else {
          const errorMessage = t('Unable to resend the verification email, please try again later');
          toast({
            variant: 'destructive',
            description: errorMessage,
          });
          await update({ id: data?.user?.id });   // string
          setMessage(errorMessage);
          router.push('/'); // Redirect to home page      
        } 
      }); 
  };

  return (
    <div className="p-8 border rounded-lg shadow-md flex flex-col gap-4">
      <h1 className="text-2xl font-bold mb-4">{t('Verify Your Email')}</h1>
      <p className={isSuccess ? 'text-green-600' : 'text-red-600'}>
        {isPending ? t('Processing') : message}
      </p>
      <Input
        type="number"
        placeholder={t('Enter 6-digit OTP')}
        value={otp}
        onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
        maxLength={6}
        className="mt-4"
        disabled={isPending || isSuccess}
      />
      <Button
        onClick={handleVerifyOtp}
        disabled={isPending || isSuccess || otp.length !== 6}
        className="mt-4 bg-green-200 hover:bg-green-300 text-black"
      >
        {t('Verify OTP')}
      </Button>
      <Button
        onClick={handleVerifyEmailAgain}
        disabled={isPending || isSuccess}
        className="mt-4 bg-blue-200 hover:bg-blue-300 text-black"
      >
        {t('Resend Verification Email')}
      </Button>
      {(isSuccess || isValidationEnded) && (
        <Link href='/' className="mt-4 inline-block text-black hover:underline">
          {t('Home Page')}
        </Link>
      )}
    </div>
  );
}
