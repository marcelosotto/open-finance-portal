import { expect, test } from '@playwright/test';

// Contra o compose do back-office com o Coletor de verdade (perfil "coletor"), com a spec 005 do BFF. O teste muda o
// teto da cota e volta ao que era, para o Coletor ficar como estava.

test('Engenharia muda a cota da coleta e volta ao que era', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Perfil de teste').selectOption('engenharia');
  await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: 'Configuração do Coletor' }).click();
  const cota = page.getByRole('table', { name: 'Valores de Cota da coleta' });
  const linha = cota.getByRole('row', { name: /Teto da coleta/ });
  const original = (await linha.getByRole('cell').first().textContent())!.trim();
  const novo = original === '21' ? '20' : '21';

  for (const [teto, motivo] of [
    [novo, 'teste de ponta a ponta do portal'],
    [original, 'volta ao teto de antes do teste'],
  ] as const) {
    await page.getByRole('button', { name: 'Editar Cota da coleta' }).click();
    const form = page.getByRole('form', { name: 'Editar Cota da coleta' });
    await form.getByLabel(/Teto da coleta/).fill(teto);
    await form.getByLabel('Motivo da mudança').fill(motivo);
    await form.getByRole('button', { name: 'Salvar' }).click();
    await expect(linha.getByRole('cell').first()).toHaveText(teto);
  }

  await expect(page.getByText(/última mudança: igor.teste/).first()).toBeVisible();
});

test('Engenharia vê as transmissoras com o cadastro; Atendimento não vê o Coletor', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Perfil de teste').selectOption('engenharia');
  const menu = page.getByRole('navigation', { name: 'Menu principal' });
  await menu.getByRole('button', { name: 'Instituições e endpoints' }).click();
  await expect(page.getByRole('table', { name: 'Transmissoras' })).toBeVisible();
  await expect(page.getByRole('button', { name: '+ Nova transmissora' })).toBeVisible();

  await page.getByLabel('Perfil de teste').selectOption('atendimento');
  await expect(menu.getByRole('button', { name: 'Instituições e endpoints' })).toHaveCount(0);
  await expect(menu.getByRole('button', { name: 'Configuração do Coletor' })).toHaveCount(0);
});

test('@coletor Engenharia vê captura e envio, filtra fluxos e abre o histórico e a transmissora', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Perfil de teste').selectOption('engenharia');
  const menu = page.getByRole('navigation', { name: 'Menu principal' });
  await menu.getByRole('button', { name: 'Saúde' }).click();
  await page.getByText('Detalhes técnicos').click();
  await expect(page.getByText(/Captura: chamadas por resultado/)).toBeVisible();
  await expect(page.getByText(/Envio: aceites por destino/)).toBeVisible();

  await menu.getByRole('button', { name: 'Fluxos com atenção' }).click();
  await page.getByLabel('Família').selectOption('emprestimo');
  await expect(page.getByText('Nenhum fluxo em quarentena.').or(page.getByRole('table', { name: 'Fluxos' }))).toBeVisible();

  await menu.getByRole('button', { name: 'Configuração do Coletor' }).click();
  await page.getByRole('button', { name: 'Histórico de Cota da coleta' }).click();
  await expect(page.getByRole('list', { name: 'Histórico de coletor.cota' }).or(page.getByText('Nenhuma mudança pelo portal.'))).toBeVisible();

  await menu.getByRole('button', { name: 'Instituições e endpoints' }).click();
  await page.getByRole('button', { name: 'Ver Banco Alfa' }).click();
  await expect(page.getByRole('complementary', { name: 'Ver Banco Alfa' })).toContainText('5a17c312-66de-4249-a161-e8939fa6b129');
});
