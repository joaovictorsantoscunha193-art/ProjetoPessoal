-- AlterTable
ALTER TABLE `pedido` ADD COLUMN `status` VARCHAR(191) NOT NULL DEFAULT 'PENDENTE';

-- CreateTable
CREATE TABLE `Comissao` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `titulo` VARCHAR(191) NOT NULL,
    `descricao` TEXT NOT NULL,
    `orcamento` DOUBLE NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'ABERTA',
    `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `clienteId` INTEGER NOT NULL,
    `artistaId` INTEGER NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Comissao` ADD CONSTRAINT `Comissao_clienteId_fkey` FOREIGN KEY (`clienteId`) REFERENCES `Usuario`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Comissao` ADD CONSTRAINT `Comissao_artistaId_fkey` FOREIGN KEY (`artistaId`) REFERENCES `Usuario`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
