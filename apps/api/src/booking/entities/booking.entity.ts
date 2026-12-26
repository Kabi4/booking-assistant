import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import type { Slot } from './slot.entity.js';

export type BookingStatus = 'confirmed' | 'cancelled';

// The schema lives in migrations/001_init.sql (synchronize is off). It also holds the partial unique index
// bookings_one_confirmed_per_slot, which is what actually prevents double-booking.
@Entity({ name: 'bookings' })
export class Booking {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'slot_id', type: 'uuid' }) slotId: string;
  @Column({ name: 'user_id', type: 'text', nullable: true }) userId: string | null;
  @Column({ name: 'customer_name', type: 'text' }) customerName: string;
  @Column({ name: 'customer_email', type: 'text' }) customerEmail: string;
  @Column({ type: 'text', default: 'confirmed' }) status: BookingStatus;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;

  @ManyToOne('Slot', 'bookings')
  @JoinColumn({ name: 'slot_id' })
  slot: Slot;
}
