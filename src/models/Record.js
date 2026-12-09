import mongoose from 'mongoose';

const recordSchema = new mongoose.Schema(
  {
    recordId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    publicId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    personalDetails: {
      fullName: { type: String, default: '', trim: true },
      dateOfBirth: { type: Date, default: null },
      placeOfBirth: { type: String, default: '', trim: true },
      gender: {
        type: String,
        enum: ['', 'Male', 'Female'],
        default: '',
      },
      citizenship: { type: String, default: '', trim: true },
      foreignPassportNumber: { type: String, default: '', trim: true },
      residenceAddress: { type: String, default: '', trim: true },
      registrationPeriodFrom: { type: Date, default: null },
      registrationDeadline: { type: Date, default: null },
      notificationNumber: { type: String, default: '', trim: true },
    },
    translations: {
      ru: {
        fullName: { type: String, default: '', trim: true },
        placeOfBirth: { type: String, default: '', trim: true },
        gender: { type: String, default: '', trim: true },
        citizenship: { type: String, default: '', trim: true },
        residenceAddress: { type: String, default: '', trim: true },
      },
      reviewed: { type: Boolean, default: false },
      reviewedAt: { type: Date, default: null },
      lastTranslatedAt: { type: Date, default: null },
    },
    publicationStatus: {
      type: String,
      enum: ['draft', 'published', 'unpublished'],
      default: 'draft',
      index: true,
    },
    publishedAt: { type: Date, default: null },
    unpublishedAt: { type: Date, default: null },
    qrCode: {
      generated: { type: Boolean, default: false },
      publicUrl: { type: String, default: '' },
      generatedAt: { type: Date, default: null },
    },
    accessProtection: {
      enabled: { type: Boolean, default: false },
      pinHash: { type: String, default: '', select: false },
    },
  },
  {
    timestamps: true,
  }
);

recordSchema.index({ publicationStatus: 1, createdAt: -1 });
recordSchema.index({ createdAt: -1 });

export const RecordModel = mongoose.model('Record', recordSchema);
