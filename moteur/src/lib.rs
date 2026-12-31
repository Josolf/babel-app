//! Le moteur de l'archive chiffrée de Babel, le même sur Windows, Android et en ligne de commande.
//! Le format est décrit en entier dans docs/ARCHIVE.md.
#![forbid(unsafe_code)]
pub mod chiffre;
pub mod cles;
pub mod erreur;
pub mod api;
pub mod archive;
pub mod cache;
pub mod etat;
#[cfg(feature = "export")]
pub mod export;
pub mod lieu;
pub mod maille;
pub mod photo;
