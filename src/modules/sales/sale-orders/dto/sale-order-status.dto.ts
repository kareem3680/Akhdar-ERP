import { IsIn, IsNotEmpty } from 'class-validator';

/** Legacy `updateStatusValidator`: a status is required, though the route decides it. */
export class SaleOrderStatusDto {
  @IsNotEmpty({ message: 'Status is required' })
  @IsIn(['approved', 'shipped', 'delivered', 'canceled'], {
    message: 'Invalid status for update',
  })
  status!: string;
}
