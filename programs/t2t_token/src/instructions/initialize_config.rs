use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::constants::{CONFIG_SEED, MINT_AUTHORITY_SEED, MINT_SEED, TOKEN_DECIMALS};
use crate::error::T2TError;
use crate::state::{ProgramConfig, ProgramInitializedEvent};

#[derive(Accounts)]
pub struct InitializeConfig<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,

    #[account(
        init,
        payer = admin,
        space = 8 + ProgramConfig::INIT_SPACE,
        seeds = [CONFIG_SEED],
        bump
    )]
    pub config: Account<'info, ProgramConfig>,

    /// CHECK: PDA used exclusively as the SPL Token Mint authority (no private key exists).
    #[account(
        seeds = [MINT_AUTHORITY_SEED],
        bump
    )]
    pub mint_authority: UncheckedAccount<'info>,

    #[account(
        init,
        payer = admin,
        seeds = [MINT_SEED],
        bump,
        mint::decimals = TOKEN_DECIMALS,
        mint::authority = mint_authority,
        mint::freeze_authority = mint_authority
    )]
    pub mint: Account<'info, Mint>,

    #[account(
        init,
        payer = admin,
        associated_token::mint = mint,
        associated_token::authority = config
    )]
    pub treasury_token_account: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub fn handle_initialize_config(
    ctx: Context<InitializeConfig>,
    reward_signer: Pubkey,
    points_per_token: u64,
) -> Result<()> {
    require!(reward_signer != Pubkey::default(), T2TError::InvalidAuthority);
    require!(points_per_token > 0, T2TError::InvalidPointsRate);

    let config = &mut ctx.accounts.config;
    config.admin = ctx.accounts.admin.key();
    config.reward_signer = reward_signer;
    config.mint = ctx.accounts.mint.key();
    config.treasury_token_account = ctx.accounts.treasury_token_account.key();
    config.decimals = TOKEN_DECIMALS;
    config.points_per_token = points_per_token;
    config.total_minted = 0;
    config.total_burned = 0;
    config.paused = false;
    config.bump = ctx.bumps.config;
    config.mint_bump = ctx.bumps.mint;
    config.mint_authority_bump = ctx.bumps.mint_authority;

    emit!(ProgramInitializedEvent {
        admin: config.admin,
        reward_signer: config.reward_signer,
        mint: config.mint,
        treasury_token_account: config.treasury_token_account,
        decimals: config.decimals,
        points_per_token: config.points_per_token,
    });

    Ok(())
}

