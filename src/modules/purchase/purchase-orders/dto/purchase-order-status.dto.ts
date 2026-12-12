import { IsIn, IsNotEmpty, ValidateBy } from 'class-validator';

/** Legacy `updateStatusValidator`: a status is required, though the route decides it. */
export class PurchaseOrderStatusDto {
  @IsNotEmpty({ message: 'Status is required' })
  @IsIn(['approved', 'shipped', 'delivered', 'canceled'], {
    message: 'Invalid status for update',
  })
  status!: string;
}

/** Units received now, by the position of the order's lines (missing means none). */
export class DeliverPurchaseOrderDto {
  @ValidateBy(
    {
      name: 'deliveredQuantities',
      validator: {
        validate: (value) =>
          Array.isArray(value) &&
          value.every(
            (item) =>
              item === null ||
              (typeof item === 'number' && Number.isFinite(item)),
          ),
      },
    },
    { message: 'Delivered quantities must be an array of numbers' },
  )
  deliveredQuantities!: (number | null)[];
}
