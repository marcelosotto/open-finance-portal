import { expect, test, type Page } from '@playwright/test';

// Contra o compose do back-office com a spec 008 do BFF e o Simulador de verdade. Cada teste cria o que usa e
// apaga no fim, para o Simulador ficar como estava.

const APLICADA = 'Mudança aplicada. A coleta reage nos próximos minutos.';

async function abrir(page: Page, perfil: string, tela: string) {
  await page.goto('/');
  await page.getByLabel('Perfil de teste').selectOption(perfil);
  await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: tela }).click();
}

test('Configuração cria, edita e inativa um banco simulado, e vê a auditoria', async ({ page }) => {
  await abrir(page, 'configuracao', 'Bancos simulados');
  await page.getByRole('button', { name: '+ Novo banco' }).click();
  let painel = page.getByRole('complementary', { name: 'Novo banco' });
  await painel.getByLabel(/^Nome/).fill('Banco Ponta a Ponta');
  await painel.getByLabel('Pessoa jurídica').check();
  await painel.getByLabel('Motivo da mudança').fill('teste de ponta a ponta do portal');
  await painel.getByRole('button', { name: 'Salvar' }).click();
  const linha = page.getByRole('table', { name: 'Bancos simulados' }).getByRole('row', { name: /Banco Ponta a Ponta/ });
  await expect(linha).toContainText('Pessoa jurídica');

  await page.getByRole('button', { name: 'Editar Banco Ponta a Ponta' }).click();
  painel = page.getByRole('complementary', { name: 'Editar Banco Ponta a Ponta' });
  await painel.getByText('Avançado').click();
  await painel.getByLabel(/Capacidade/).fill('500');
  await painel.getByLabel('Motivo da mudança').fill('mais capacidade no teste');
  await painel.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText(APLICADA)).toBeVisible();

  await page.getByRole('button', { name: 'Inativar Banco Ponta a Ponta' }).click();
  await page.getByLabel('Motivo da mudança').fill('fim do teste de ponta a ponta');
  await page.getByRole('button', { name: 'Inativar', exact: true }).click();
  await expect(page.getByText('Banco Ponta a Ponta não tinha clientes e foi apagado.')).toBeVisible();
  await expect(linha).toHaveCount(0);

  await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: 'Auditoria' }).click();
  await expect(page.getByRole('table', { name: 'Auditoria' })).toContainText('mais capacidade no teste');
});

test('Configuração copia um perfil de dados pronto e apaga a cópia', async ({ page }) => {
  await abrir(page, 'configuracao', 'Perfis');
  await page.getByRole('button', { name: 'Copiar sem-movimento' }).click();
  const painel = page.getByRole('complementary', { name: 'Copiar perfil de dados' });
  await painel.getByLabel(/^Nome/).fill('e2e-sem-movimento');
  await painel.getByLabel('Motivo da mudança').fill('teste de ponta a ponta do portal');
  await painel.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('table', { name: 'Perfis de dados' })).toContainText('e2e-sem-movimento');

  await page.getByRole('button', { name: 'Apagar e2e-sem-movimento' }).click();
  await page.getByLabel('Motivo da mudança').fill('fim do teste de ponta a ponta');
  await page.getByRole('button', { name: 'Apagar', exact: true }).click();
  await expect(page.getByText('Perfil e2e-sem-movimento apagado.')).toBeVisible();
});

test('Configuração cria uma regra, desliga e apaga', async ({ page }) => {
  await abrir(page, 'configuracao', 'Cenários e anomalias');
  await page.getByRole('button', { name: '+ Nova regra' }).click();
  const painel = page.getByRole('complementary', { name: 'Nova regra' });
  await painel.getByLabel(/^Nome/).fill('e2e-atraso');
  await painel.getByLabel('Cliente fictício').fill('00000000000');
  await painel.getByLabel(/Atraso \(ms\)/).fill('10');
  await painel.getByLabel('Motivo da mudança').fill('teste de ponta a ponta do portal');
  await painel.getByRole('button', { name: 'Salvar' }).click();
  const interruptor = page.getByRole('switch', { name: 'Ligada e2e-atraso' });
  await expect(interruptor).toBeChecked();

  await interruptor.click();
  await page.getByLabel('Motivo da mudança').fill('desligar a regra do teste');
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(interruptor).not.toBeChecked();

  await page.getByRole('button', { name: 'Apagar e2e-atraso' }).click();
  await page.getByLabel('Motivo da mudança').fill('fim do teste de ponta a ponta');
  await page.getByRole('button', { name: 'Apagar', exact: true }).click();
  await expect(interruptor).toHaveCount(0);
});

test('Engenharia vê os bancos simulados sem mudar', async ({ page }) => {
  await abrir(page, 'engenharia', 'Bancos simulados');
  await expect(page.getByRole('table', { name: 'Bancos simulados' })).toContainText('Banco Lento');
  await expect(page.getByRole('button', { name: '+ Novo banco' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ver Banco Lento' }).click();
  await expect(page.getByRole('complementary', { name: 'Ver Banco Lento' }).getByLabel(/^Nome/)).toBeDisabled();
});
