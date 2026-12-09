import { IsMongoId, IsOptional } from 'class-validator';

export class OrganizationRefDto {
  @IsOptional()
  @IsMongoId({ message: 'Invalid organization_id format' })
  organization_id?: string;
}
