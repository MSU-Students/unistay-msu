import { Injectable } from '@nestjs/common';
import { CreateDisputeDto } from './dto/create-dispute.dto';
import { UpdateDisputeDto } from './dto/update-dispute.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Dispute } from './entities/dispute.entity';

@Injectable()
export class DisputesService {
  constructor(
      @InjectRepository(Dispute)
      private readonly disputeRepo: Repository<Dispute>,
  ) {}

  create(createDisputeDto: CreateDisputeDto) {
      const dispute = this.disputeRepo.create({
        ...createDisputeDto,
      });
    return this.disputeRepo.save(dispute);
  }


  findAll() {
    const disputes = this.disputeRepo.find();
    return disputes;
  }

  findOne(id: string) {
    const dispute = this.disputeRepo.findOne({ where: { id } });
    return dispute;
  }


  async update(id: string, updateDisputeDto: UpdateDisputeDto) {
    const dispute = await this.disputeRepo.findOne({ where: { id } });
    if (!dispute) {
      throw new Error(`Dispute with ID ${id} not found`);
    }
    Object.assign(dispute, updateDisputeDto);
    await this.disputeRepo.save(dispute);
    return dispute;
  }

  async remove(id: string) {
    const dispute = await this.disputeRepo.findOne({ where: { id } });
    if (!dispute) {
      throw new Error(`Dispute with ID ${id} not found`);
    }
    await this.disputeRepo.remove(dispute);
    return dispute;
  }
}
