use anchor_lang::prelude::*;
use anchor_spl::token::{self, Burn, Mint, Token, TokenAccount};

use crate::constants::{CONFIG_SEED, MINT_SEED};
use crate::error::T2TError;
use crate::state::{ProgramConfig, TokensBurnedEvent};

#[derive(Accounts)]
pub struct BurnTokens<'info> {
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [CONFIG_SEED],
        bump = config.bump,
        constraint = !config.paused @ T2TError::ProgramPaused
    )]
    pub config: Account<'info, ProgramConfig>,

    #[account(
        mut,
        address = config.mint @ T2TError::InvalidMint,
        seeds = [MINT_SEED],
        bump = config.mint_bump
    )]
    pub mint: Account<'info, Mint>,

    #[account(
        mut,
        token::mint = mint,
        token::authority = authority
    )]
    pub token_account: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

pub fn handle_burn_tokens(ctx: Context<BurnTokens>, amount: u64) -> Result<()> {
    require!(amount > 0, T2TError::InvalidAmount);
    require!(
        ctx.accounts.token_account.amount >= amount,
        T2TError::InsufficientBalance
    );

    let cpi_ctx = CpiContext::new(
        ctx.accounts.token_program.key(),
        Burn {
            mint: ctx.accounts.mint.to_account_info(),
            from: ctx.accounts.token_account.to_account_info(),
            authority: ctx.accounts.authority.to_account_info(),
        },
    );
    token::burn(cpi_ctx, amount)?;

    let config = &mut ctx.accounts.config;
    config.total_burned = config
        .total_burned
        .checked_add(amount)
        .ok_or(T2TError::MathOverflow)?;

    let clock = Clock::get()?;
    emit!(TokensBurnedEvent {
        authority: ctx.accounts.authority.key(),
        amount,
        total_burned: config.total_burned,
        timestamp: clock.unix_timestamp,
    });

    Ok(())
}

