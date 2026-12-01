-- A confirmação de e-mail passou a ser exigida para entrar com senha. Quem se cadastrou antes
-- da regra continua entrando: as contas existentes contam como confirmadas.
UPDATE "User" SET "emailVerified" = true WHERE "emailVerified" = false;
