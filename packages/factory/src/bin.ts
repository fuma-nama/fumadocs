#!/usr/bin/env node
import { cli } from './cli';
import { github } from './github';

cli(github());
