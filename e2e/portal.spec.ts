import { expect, test, type Page } from '@playwright/test';

// Contra o compose do back-office. Os testes @dubles dependem dos arquivos de resposta dos dublês (perfil "dubles").

async function entrarComo(page: Page, perfil: 'atendimento' | 'engenharia') {
  await page.goto('/');
  await page.getByLabel('Perfil de teste').selectOption(perfil);
  await expect(page.getByRole('heading', { name: 'Situação da plataforma' })).toBeVisible();
}

const menu = (page: Page) => page.getByRole('navigation', { name: 'Menu principal' });

test('Atendimento vê a situação da plataforma sem o detalhe técnico @dubles', async ({ page }) => {
  await entrarComo(page, 'atendimento');
  await expect(page.getByRole('article', { name: 'Coleta' })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Simulador' })).toContainText('Os bancos simulados estão respondendo.');
  await expect(page.getByRole('article', { name: 'Qualidade (MQD)' })).toContainText('Sem informação');
  await expect(page.getByRole('table', { name: 'Bancos' })).toContainText('Banco Lento');
  await expect(page.getByRole('button', { name: 'Copiar resumo para a engenharia' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ver detalhe técnico' })).toHaveCount(0);
  await expect(menu(page).getByText('Coletor')).toHaveCount(0);
});

test('Atendimento busca o cliente por CPF e vê o caso em frases', async ({ page }) => {
  await entrarComo(page, 'atendimento');
  await menu(page).getByRole('button', { name: 'Busca do cliente' }).click();
  const campo = page.locator('input[type="password"]');
  await campo.fill('12345678909');
  await expect(campo).toHaveValue('123.456.789-09');
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(page.getByRole('heading', { name: 'Cliente ***.456.789-**' })).toBeVisible();
  await expect(page.getByText('Dados que o cliente trouxe de outros bancos')).toBeVisible();
  await expect(page.getByRole('article', { name: 'Banco Alfa' })).toBeVisible();
  await expect(page.getByText('Dados que o cliente levou para outros bancos')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'O que dizer ao cliente' })).toBeVisible();
  await expect(page.locator('body')).not.toContainText('12345678909');
  expect(page.url()).not.toContain('123');
});

test('Engenharia abre a saúde do Coletor e os fluxos @dubles', async ({ page }) => {
  await entrarComo(page, 'engenharia');
  await page.getByRole('button', { name: 'Ver detalhe técnico' }).click();
  await expect(page.getByRole('table', { name: 'Transmissoras' })).toContainText('Banco Lento');
  await page.getByText('Detalhes técnicos').click();
  const tabela = page.getByRole('table', { name: 'Detalhes por transmissora' });
  await expect(tabela).toContainText('Banco Lento');
  await expect(tabela).toContainText('2 h');
  await menu(page).getByRole('button', { name: 'Fluxos com atenção' }).click();
  await expect(page.getByRole('table', { name: 'Fluxos' })).toContainText('urn:bancobeta:B7731');
  await page.getByRole('tab', { name: 'Bloqueados' }).click();
  // O dublê do Coletor não filtra por estado: aqui só a aba muda.
  await expect(page.getByRole('tab', { name: 'Bloqueados' })).toHaveAttribute('aria-selected', 'true');
});

test('só há Atendimento e Engenharia no seletor e o perfil fica depois de recarregar', async ({ page }) => {
  await entrarComo(page, 'engenharia');
  await expect(page.getByLabel('Perfil de teste').locator('option')).toHaveText(['Atendimento', 'Engenharia']);
  await expect(menu(page).getByRole('button', { name: 'Configuração do Coletor' })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Perfil de teste')).toHaveValue('engenharia');
});
