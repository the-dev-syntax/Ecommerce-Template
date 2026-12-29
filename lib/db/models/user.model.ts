import { Schema, Model, model, models, type Document } from 'mongoose';
import bcrypt from 'bcryptjs';
import { IUserInput } from '@/types'; 
import type { UserAddress } from '@/types';
import { AuthenticatedUser } from '@/types/next-auth';


export interface IUser extends Omit<Document, '_id'>, IUserInput {
  _id: string;
  createdAt: Date;
  updatedAt: Date;
  browsingHistory?: { product: string; category: string; viewedAt: Date }[];
  passwordResetToken?: string;
  passwordResetExpires?: Date;
  passwordChangedAt?: Date;
  tokenVersion?: number;
  // Pending email change: the account email stays untouched until the OTP
  // sent to the new address is verified.
  pendingEmail?: string | null;
  pendingEmailToken?: string | null;
  pendingEmailExpires?: Date | null;
  failedOtpAttempts?: number;
  otpLockedUntil?: Date | null;
  addresses?: UserAddress[];
  phone?: string | null;
  phoneVerified?: boolean;
  phoneVerifiedAt?: Date | null;
  verifiedPhones?: { phone: string; verifiedAt: Date }[];
  // Tawked verification currently in flight (kept out of normal reads).
  phoneOtpId?: string | null;
  phoneOtpPhone?: string | null;
  phoneOtpExpires?: Date | null;
  // Two-factor authentication (admin launch requirement; available to all).
  twoFactorEnabled?: boolean;
  twoFactorSecret?: string | null;
  twoFactorPendingSecret?: string | null;
  twoFactorRecoveryCodes?: string[];
  // Terms/privacy acceptance evidence captured at sign-up.
  termsAcceptedAt?: Date | null;
  termsVersion?: string | null;
  // Set when a customer closes their account. The profile is anonymized while
  // order/invoice records are retained for statutory tax retention.
  accountDeletedAt?: Date | null;
}

// 2. Interface for statics
export interface IUserModel extends Model<IUser> {
  authenticate(email: string, password: string): Promise<AuthenticatedUser | null>;
}

// 3. Define schema with statics typing
const UserSchema = new Schema<IUser, IUserModel>({
  name: { type: String },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ["admin", "user"], default: "user" },
  emailVerified: { type: Date, default: null },
  verificationToken: { type: String, select: false },
  verificationTokenExpires: { type: Date, select: false },
  pendingEmail: { type: String, default: null, select: false },
  pendingEmailToken: { type: String, select: false },
  pendingEmailExpires: { type: Date, select: false },
  failedOtpAttempts: { type: Number, default: 0 },
  otpLockedUntil: { type: Date, default: null },
  passwordResetToken: { type: String, select: false },
  passwordResetExpires: { type: Date, select: false },
  passwordChangedAt: { type: Date },
  tokenVersion: { type: Number, default: 0 },
  browsingHistory: [
    {
      product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
      category: { type: String, required: true },
      viewedAt: { type: Date, default: Date.now },
    },
  ],
  // Saved address book. `id` is a server-generated opaque id so the client can
  // address an entry without exposing Mongo subdocument ids.
  addresses: [
    {
      _id: false,
      id: { type: String, required: true },
      fullName: { type: String, required: true },
      street: { type: String, required: true },
      city: { type: String, required: true },
      province: { type: String, required: true },
      postalCode: { type: String, required: true },
      country: { type: String, required: true },
      district: { type: String, default: '' },
      nationalAddress: { type: String, default: '' },
      phone: { type: String, required: true },
      isDefault: { type: Boolean, default: false },
    },
  ],
  // Phone verification (Tawked Verify). E.164 numbers only.
  phone: { type: String, default: null },
  phoneVerified: { type: Boolean, default: false },
  phoneVerifiedAt: { type: Date, default: null },
  verifiedPhones: [
    {
      _id: false,
      phone: { type: String, required: true },
      verifiedAt: { type: Date, default: Date.now },
    },
  ],
  // In-flight Tawked verification id — server-only, never serialized.
  phoneOtpId: { type: String, default: null, select: false },
  phoneOtpPhone: { type: String, default: null, select: false },
  phoneOtpExpires: { type: Date, default: null, select: false },
  twoFactorEnabled: { type: Boolean, default: false },
  twoFactorSecret: { type: String, default: null, select: false },
  twoFactorPendingSecret: { type: String, default: null, select: false },
  twoFactorRecoveryCodes: { type: [String], default: [], select: false },
  termsAcceptedAt: { type: Date, default: null },
  termsVersion: { type: String, default: null },
  accountDeletedAt: { type: Date, default: null },
}, { timestamps: true });

// Case-insensitive uniqueness. The legacy field-level unique index is
// case-sensitive, so Admin@example.com and admin@example.com could coexist
// even though every lookup uses a strength-2 collation.
UserSchema.index(
  { email: 1 },
  {
    unique: true,
    collation: { locale: 'en', strength: 2 },
    name: 'email_ci_unique',
  }
)

// Hash on every save path. Flows that already hash (registerUser,
// resetPassword) pass a value with a bcrypt prefix, so they are skipped and
// never double-hashed.
UserSchema.pre('save', async function () {
  if (!this.isModified('password')) return
  if (typeof this.password !== 'string') return
  if (/^\$2[aby]\$/.test(this.password)) return
  this.password = await bcrypt.hash(this.password, 12)
});

// 4. Static method implementation
UserSchema.statics.authenticate = async function (
  email: string,
  password: string
): Promise<AuthenticatedUser | null> {
 
  const normalizedEmail = email.trim().toLowerCase();
  const user = await this.findOne({ email: normalizedEmail })
    .collation({ locale: 'en', strength: 2 })
    .select("+password");
  if (!user || !user.password) return null;

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) return null;
  
  return {
    id: user._id.toString(),
    name: user.name || user.email.split("@")[0],
    email: user.email,
    role: user.role,
    emailVerified: user.emailVerified,
    twoFactorEnabled: Boolean(user.twoFactorEnabled),
  };
};

// 5. Export the model
const User = models.User as unknown as IUserModel || model<IUser, IUserModel>("User", UserSchema);

export default User;

/*
import { IUserInput } from '@/types'

import {
  Document, 
  Model,
  model,
  models,
  Schema,
} from 'mongoose'


export interface IUser extends Document, IUserInput {
  _id: string
  createdAt: Date
  updatedAt: Date
}



const userSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    password: { type: String, required: true, select: false, minlength: 6 },
    image: { type: String },
    emailVerified: { type: Date, default: null },
    verificationToken: { type: String, default: null },
    verificationTokenExpires: { type: Date, default: null },    
  },   
  {
    timestamps: true,
  },

)


// if you make a Schema before use it , if not make a new Schema "Schema = Blueprint"
const User = (models.User as Model<IUser>) || model<IUser>('User', userSchema)

export default User
*/
