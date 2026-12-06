-- Saldo inicial da conta: um valor num dia de partida, sem virar receita. Pode ser zero ou
-- negativo (conta no cheque especial), mas valor e data andam juntos.
ALTER TABLE "User" ADD COLUMN "openingBalance" DECIMAL(15,2),
ADD COLUMN "openingBalanceDate" TIMESTAMP(3);

ALTER TABLE "User"
ADD CONSTRAINT "User_opening_balance_complete" CHECK (
  ("openingBalance" IS NULL) = ("openingBalanceDate" IS NULL)
);
