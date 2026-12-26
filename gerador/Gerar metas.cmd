@echo off
rem Abre o gerador de metas com dois cliques. A janela fica aberta no fim, para dar tempo de ler.
rem chcp 65001: os acentos deste arquivo e do programa saem certos no console.
chcp 65001 >nul
title Maceió 2027: gerar metas
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto semnode
node gerar.mjs %*
goto fim

:semnode
echo O Node.js não está instalado neste PC.
echo Instale a versão LTS em https://nodejs.org e abra este arquivo de novo.

:fim
echo.
pause
