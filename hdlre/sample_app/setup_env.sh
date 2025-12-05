#!/bin/bash

# Set up HDLRE environment
export HDLRE_HOST=lintdev35a.development.c.na-us-1.cloud.sap
export HDLRE_PORT=2638
export HDLRE_USER=dba
export HDLRE_PASSWORD=sql
export HDLRE_DATABASE=mydldb

# Set up SAP IQ environment
export IQDIR17=/sapmnt/home/i063620/iq-client/IQ-17_2
export IQ_DBCAPI_DIR=/sapmnt/home/i063620/iq-client/IQ-17_2/lib64
export LD_LIBRARY_PATH=/sapmnt/home/i063620/iq-client/IQ-17_2/lib64:$LD_LIBRARY_PATH

echo "🔧 Environment configured:"
echo "   HDLRE_HOST: $HDLRE_HOST"
echo "   HDLRE_USER: $HDLRE_USER"
echo "   HDLRE_DATABASE: $HDLRE_DATABASE"
echo "   IQ_DBCAPI_DIR: $IQ_DBCAPI_DIR"
