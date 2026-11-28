use anchor_lang::prelude::*;
use anchor_lang::solana_program::instruction::{AccountMeta, Instruction};
use anchor_lang::solana_program::program::invoke_signed;
use anchor_spl::token::Mint;

use crate::constants::{CONFIG_SEED, MINT_AUTHORITY_SEED, MINT_SEED};
use crate::error::T2TError;
use crate::state::ProgramConfig;

pub const TOKEN_METADATA_PROGRAM_ID: Pubkey =
    pubkey!("metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s");

#[derive(AnchorSerialize)]
struct CreateMetadataV3Args {
    discriminator: u8,
    name: String,
    symbol: String,
    uri: String,
    seller_fee_basis_points: u16,
    creators: Option<Vec<u8>>,
    collection: Option<u8>,
    uses: Option<u8>,
    is_mutable: bool,
    collection_details: Option<u8>,
}

#[derive(Accounts)]
pub struct CreateTokenMetadata<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,

    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump,
        constraint = admin.key() == config.admin @ T2TError::UnauthorizedAdmin
    )]
    pub config: Account<'info, ProgramConfig>,

    #[account(
        address = config.mint @ T2TError::InvalidMint,
        seeds = [MINT_SEED],
        bump = config.mint_bump
    )]
    pub mint: Account<'info, Mint>,

    /// CHECK: Program-controlled PDA acting as SPL Token mint authority.
    #[account(
        seeds = [MINT_AUTHORITY_SEED],
        bump = config.mint_authority_bump
    )]
    pub mint_authority: UncheckedAccount<'info>,

    /// CHECK: Metaplex Metadata PDA derived from [b"metadata", token_metadata_program, mint].
    #[account(
        mut,
        seeds = [b"metadata", token_metadata_program.key().as_ref(), mint.key().as_ref()],
        seeds::program = token_metadata_program.key(),
        bump
    )]
    pub metadata: UncheckedAccount<'info>,

    /// CHECK: Verified Metaplex Token Metadata program ID.
    #[account(address = TOKEN_METADATA_PROGRAM_ID)]
    pub token_metadata_program: UncheckedAccount<'info>,

    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}

pub fn handle_create_token_metadata(
    ctx: Context<CreateTokenMetadata>,
    name: String,
    symbol: String,
    uri: String,
) -> Result<()> {
    let trimmed_name = name.trim();
    let trimmed_symbol = symbol.trim();
    let trimmed_uri = uri.trim();
    require!(
        !trimmed_name.is_empty() && trimmed_name.len() <= 32,
        T2TError::InvalidCampaignName
    );
    require!(
        !trimmed_symbol.is_empty() && trimmed_symbol.len() <= 10,
        T2TError::InvalidCampaignName
    );
    require!(trimmed_uri.len() <= 200, T2TError::InvalidCampaignName);

    let args = CreateMetadataV3Args {
        discriminator: 33, // CreateMetadataAccountV3
        name: trimmed_name.to_string(),
        symbol: trimmed_symbol.to_string(),
        uri: trimmed_uri.to_string(),
        seller_fee_basis_points: 0,
        creators: None,
        collection: None,
        uses: None,
        is_mutable: true,
        collection_details: None,
    };

    let mut data = Vec::with_capacity(256);
    args.serialize(&mut data)?;

    let ix = Instruction {
        program_id: ctx.accounts.token_metadata_program.key(),
        accounts: vec![
            AccountMeta::new(ctx.accounts.metadata.key(), false),
            AccountMeta::new_readonly(ctx.accounts.mint.key(), false),
            AccountMeta::new_readonly(ctx.accounts.mint_authority.key(), true),
            AccountMeta::new(ctx.accounts.admin.key(), true),
            AccountMeta::new_readonly(ctx.accounts.admin.key(), true),
            AccountMeta::new_readonly(ctx.accounts.system_program.key(), false),
            AccountMeta::new_readonly(ctx.accounts.rent.key(), false),
        ],
        data,
    };

    let authority_bump = ctx.accounts.config.mint_authority_bump;
    let signer_seeds: &[&[&[u8]]] = &[&[MINT_AUTHORITY_SEED, &[authority_bump]]];

    invoke_signed(
        &ix,
        &[
            ctx.accounts.metadata.to_account_info(),
            ctx.accounts.mint.to_account_info(),
            ctx.accounts.mint_authority.to_account_info(),
            ctx.accounts.admin.to_account_info(),
            ctx.accounts.admin.to_account_info(),
            ctx.accounts.system_program.to_account_info(),
            ctx.accounts.rent.to_account_info(),
        ],
        signer_seeds,
    )?;

    Ok(())
}

